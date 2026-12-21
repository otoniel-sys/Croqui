//! Claude pela assinatura: o programa oficial (Claude Code) no modo automático, com todas as
//! ferramentas desligadas. As saídas gravadas nos testes são reais (versão 2.1.319).

use super::{ErroIa, Janela, JanelaCota, PedidoIa, RespostaIa, Situacao, TipoErroIa, limpar_mensagem};
use serde_json::{Value, json};

/// Cada imagem é lida uma vez só, e gravar o cache pesa o dobro na cota.
pub const AMBIENTE: [(&str, &str); 1] = [("DISABLE_PROMPT_CACHING", "1")];
/// Desligam ferramentas, plugins, hooks, conectores e o histórico, em toda chamada.
const TRAVAS: [&str; 3] = ["--safe-mode", "--strict-mcp-config", "--no-session-persistence"];

pub const COTA_ACABOU: &str =
    "A cota do Claude acabou. Os locais já lidos estão salvos; continue quando ela renovar.";

pub fn argumentos(pedido: &PedidoIa) -> Vec<String> {
    let esquema = pedido.esquema.to_string();
    let pares = [
        ("--model", pedido.modelo.as_str()),
        ("--tools", ""),
        ("--input-format", "stream-json"),
        ("--output-format", "stream-json"),
        ("--system-prompt", pedido.instrucoes.as_str()),
        ("--json-schema", esquema.as_str()),
    ];
    let mut args = vec!["-p".to_string(), "--verbose".to_string()];
    args.extend(TRAVAS.map(String::from));
    args.extend(pares.into_iter().flat_map(|(nome, valor)| [nome.to_string(), valor.to_string()]));
    args
}

pub fn argumentos_da_cota() -> Vec<String> {
    let mut args: Vec<String> = ["-p", "/usage", "--output-format", "json"].map(String::from).to_vec();
    args.extend(TRAVAS.map(String::from));
    args
}

/// A mensagem do usuário numa linha só, com a imagem antes do texto.
pub fn entrada(pedido: &PedidoIa, imagem_b64: Option<&str>) -> Vec<u8> {
    let mut conteudo = Vec::new();
    if let Some(dados) = imagem_b64 {
        conteudo.push(json!({
            "type": "image",
            "source": { "type": "base64", "media_type": "image/jpeg", "data": dados }
        }));
    }
    conteudo.push(json!({ "type": "text", "text": pedido.texto }));
    let mensagem = json!({ "type": "user", "message": { "role": "user", "content": conteudo } });
    format!("{mensagem}\n").into_bytes()
}

/// O texto da resposta (o objeto pedido no esquema) e a cota que o programa informou no caminho.
pub fn ler(stdout: &str) -> Result<RespostaIa, ErroIa> {
    // O programa às vezes escreve avisos que não são JSON no meio da saída.
    let eventos: Vec<Value> = stdout.lines().filter_map(|linha| serde_json::from_str(linha).ok()).collect();
    let do_tipo = |tipo: &str| eventos.iter().filter(move |e| e["type"] == tipo).collect::<Vec<_>>();

    let origem = do_tipo("system").iter().find_map(|e| e["apiKeySource"].as_str());
    if origem.is_some_and(|origem| origem != "none") {
        return Err(ErroIa::novo(
            TipoErroIa::Chave,
            "O Claude Code está usando uma chave de API, que é cobrada à parte. Entre com o seu plano: rode claude e use /login.",
        ));
    }

    let limites = do_tipo("rate_limit_event");
    let resultado = do_tipo("result").last().copied();
    let com_erro = resultado.is_none_or(|r| r["is_error"] == true);
    let detalhe = resultado.and_then(|r| r["result"].as_str()).unwrap_or_default();
    if com_erro {
        let codigo = do_tipo("assistant").iter().find_map(|e| e["error"].as_str()).unwrap_or_default();
        let recusado = limites.iter().any(|e| e["rate_limit_info"]["status"] == "rejected");
        let fala_de_limite = detalhe.to_ascii_lowercase().contains("limit");
        return Err(if recusado || codigo == "rate_limit" || fala_de_limite {
            ErroIa::novo(TipoErroIa::Limite, COTA_ACABOU)
        } else if codigo == "authentication_failed" {
            ErroIa::novo(
                TipoErroIa::Chave,
                "O Claude Code está sem login. Abra um terminal, rode claude e entre com a sua conta.",
            )
        } else if codigo == "model_not_found" {
            ErroIa::novo(
                TipoErroIa::Resposta,
                "O Claude não conhece o modelo escolhido. Troque em Configurações de IA.",
            )
        } else if detalhe.is_empty() {
            ErroIa::novo(TipoErroIa::Resposta, "O Claude Code fechou sem responder.")
        } else {
            ErroIa::novo(TipoErroIa::Resposta, format!("O Claude Code respondeu com erro: {}", limpar_mensagem(detalhe)))
        });
    }

    let objeto = resultado.map(|r| &r["structured_output"]).filter(|o| o.is_object());
    let texto = objeto
        .ok_or_else(|| ErroIa::novo(TipoErroIa::Resposta, "O Claude não devolveu a leitura no formato pedido."))?
        .to_string();
    let cota = limites.last().and_then(|e| cota_do_evento(&e["rate_limit_info"]["unifiedWindows"]));
    Ok(RespostaIa { texto, cota })
}

fn cota_do_evento(janelas: &Value) -> Option<Vec<JanelaCota>> {
    let ler = |nome: &str, janela: Janela| {
        let dados = &janelas[nome];
        Some(JanelaCota {
            janela,
            usado: (dados["utilization"].as_f64()? * 1000.0).round() / 10.0,
            renova: dados["resetsAt"].as_i64().map(|segundos| segundos.to_string()),
        })
    };
    let cota: Vec<_> = [ler("five_hour", Janela::Sessao), ler("seven_day", Janela::Semana)].into_iter().flatten().collect();
    (!cota.is_empty()).then_some(cota)
}

/// Resposta de `claude auth status`. Ela também traz e-mail e organização, que ficam aqui.
pub fn ler_situacao(stdout: &str) -> Situacao {
    let Ok(dados) = serde_json::from_str::<Value>(stdout) else { return Situacao::Desconhecido };
    if dados["loggedIn"] == false {
        return Situacao::SemLogin;
    }
    match (dados["authMethod"].as_str(), dados["subscriptionType"].as_str()) {
        (Some("claude.ai"), Some(_)) => Situacao::Pronto,
        (Some("api_key" | "api_key_helper"), _) => Situacao::LoginApi,
        _ => Situacao::Desconhecido,
    }
}

/// Resposta de `/usage`: "Current session: 20% used · resets Dec 21, 12:50pm (America/Fortaleza)".
pub fn ler_cota(stdout: &str) -> Option<Vec<JanelaCota>> {
    let dados: Value = serde_json::from_str(stdout).ok()?;
    let texto = dados["result"].as_str()?;
    let ler = |comeco: &str, janela: Janela| {
        let linha = texto.lines().find(|linha| linha.starts_with(comeco))?;
        let usado = linha.split_once(": ")?.1.split_once("% used")?.0.trim().parse().ok()?;
        let renova = linha.split_once("resets ").map(|(_, r)| r.split(" (").next().unwrap_or(r).trim().to_string());
        Some(JanelaCota { janela, usado, renova })
    };
    let cota: Vec<_> =
        [ler("Current session", Janela::Sessao), ler("Current week (all models)", Janela::Semana)].into_iter().flatten().collect();
    (!cota.is_empty()).then_some(cota)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ia::Provedor;

    const LEITURA: &str = include_str!("gravadas/claude_code_leitura.jsonl");
    const SEM_LOGIN: &str = include_str!("gravadas/claude_code_sem_login.jsonl");
    const MODELO: &str = include_str!("gravadas/claude_code_modelo.jsonl");
    const USO: &str = include_str!("gravadas/claude_code_uso.json");

    fn pedido(modelo: &str) -> PedidoIa {
        PedidoIa {
            provedor: Provedor::Claude,
            conexao: crate::ia::Conexao::Assinatura,
            modelo: modelo.into(),
            instrucoes: "INSTRUCOES".into(),
            texto: "TEXTO".into(),
            imagem: None,
            esquema: json!({ "type": "object", "properties": { "descricao": { "type": "string" } } }),
        }
    }

    fn erro(stdout: &str) -> (TipoErroIa, String) {
        let erro = ler(stdout).unwrap_err();
        (erro.tipo, erro.mensagem)
    }

    #[test]
    fn argumentos_desligam_tudo() {
        let args = argumentos(&pedido("opus"));
        let depois = |nome: &str| args[args.iter().position(|x| x == nome).unwrap() + 1].as_str();
        assert_eq!(
            (depois("--tools"), depois("--model"), depois("--input-format"), depois("--output-format")),
            ("", "opus", "stream-json", "stream-json")
        );
        for flag in ["-p", "--safe-mode", "--strict-mcp-config", "--no-session-persistence", "--verbose"] {
            assert!(args.iter().any(|x| x == flag), "{flag}");
        }
        assert_eq!(depois("--system-prompt"), "INSTRUCOES");
        assert_eq!(serde_json::from_str::<Value>(depois("--json-schema")).unwrap(), pedido("opus").esquema);
    }

    #[test]
    fn entrada_tem_imagem_antes_do_texto_numa_linha_so() {
        let bruta = String::from_utf8(entrada(&pedido("opus"), Some("QUJD"))).unwrap();
        assert_eq!(bruta.lines().count(), 1);
        assert!(bruta.ends_with('\n'));
        let valor: Value = serde_json::from_str(&bruta).unwrap();
        let conteudo = &valor["message"]["content"];
        assert_eq!(conteudo[0]["source"], json!({ "type": "base64", "media_type": "image/jpeg", "data": "QUJD" }));
        assert_eq!(conteudo[1]["text"], "TEXTO");

        let sem_imagem: Value = serde_json::from_slice(&entrada(&pedido("opus"), None)).unwrap();
        assert_eq!(sem_imagem["message"]["content"], json!([{ "type": "text", "text": "TEXTO" }]));
    }

    #[test]
    fn le_a_resposta_e_a_cota() {
        let resposta = ler(LEITURA).unwrap();
        assert_eq!(serde_json::from_str::<Value>(&resposta.texto).unwrap()["descricao"], "Uma igreja.");
        assert_eq!(
            resposta.cota.unwrap(),
            [
                JanelaCota { janela: Janela::Sessao, usado: 14.0, renova: Some("1797868200".into()) },
                JanelaCota { janela: Janela::Semana, usado: 30.0, renova: Some("1797940800".into()) },
            ]
        );
    }

    #[test]
    fn sem_login_e_erro_de_chave() {
        let mensagem = "O Claude Code está sem login. Abra um terminal, rode claude e entre com a sua conta.";
        assert_eq!(erro(SEM_LOGIN), (TipoErroIa::Chave, mensagem.into()));
    }

    #[test]
    fn modelo_inexistente_ignora_linha_que_nao_e_json() {
        let mensagem = "O Claude não conhece o modelo escolhido. Troque em Configurações de IA.";
        assert_eq!(erro(MODELO), (TipoErroIa::Resposta, mensagem.into()));
    }

    #[test]
    fn login_por_chave_nao_e_aceito() {
        let mensagem = "O Claude Code está usando uma chave de API, que é cobrada à parte. Entre com o seu plano: rode claude e use /login.";
        let com_chave = LEITURA.replace(r#""apiKeySource":"none""#, r#""apiKeySource":"ANTHROPIC_API_KEY""#);
        assert_eq!(erro(&com_chave), (TipoErroIa::Chave, mensagem.into()));
    }

    #[test]
    fn cota_acabou_e_erro_de_limite() {
        let falhou = r#"{"type":"result","is_error":true,"result":"Falhou"}"#;
        for stdout in [
            format!("{}\n{falhou}", r#"{"type":"assistant","error":"rate_limit"}"#),
            format!("{}\n{falhou}", r#"{"type":"rate_limit_event","rate_limit_info":{"status":"rejected"}}"#),
            r#"{"type":"result","is_error":true,"result":"You've hit your session limit"}"#.to_string(),
        ] {
            assert_eq!(erro(&stdout), (TipoErroIa::Limite, COTA_ACABOU.into()), "{stdout}");
        }
    }

    #[test]
    fn saida_sem_resultado_ou_sem_objeto_e_erro_de_resposta() {
        assert_eq!(erro("").0, TipoErroIa::Resposta);
        assert_eq!(erro(r#"{"type":"result","is_error":false,"result":"oi"}"#).0, TipoErroIa::Resposta);
        let outro = erro(r#"{"type":"result","is_error":true,"result":"quebrou com sk-ant-SEGREDO"}"#);
        assert_eq!(outro.1, "O Claude Code respondeu com erro: quebrou com [chave]");
    }

    #[test]
    fn situacao_do_login() {
        let plano = r#"{"loggedIn":true,"authMethod":"claude.ai","subscriptionType":"pro","email":"x"}"#;
        assert_eq!(ler_situacao(plano), Situacao::Pronto);
        assert_eq!(ler_situacao(r#"{"loggedIn":false,"authMethod":"none"}"#), Situacao::SemLogin);
        assert_eq!(ler_situacao(r#"{"loggedIn":true,"authMethod":"api_key"}"#), Situacao::LoginApi);
        assert_eq!(ler_situacao(r#"{"loggedIn":true,"authMethod":"claude.ai"}"#), Situacao::Desconhecido);
        assert_eq!(ler_situacao("texto novo"), Situacao::Desconhecido);
    }

    #[test]
    fn cota_pelo_comando_usage() {
        assert_eq!(
            ler_cota(USO).unwrap(),
            [
                JanelaCota { janela: Janela::Sessao, usado: 20.0, renova: Some("Dec 21, 12:50pm".into()) },
                JanelaCota { janela: Janela::Semana, usado: 31.0, renova: Some("Dec 22, 9am".into()) },
            ]
        );
        assert_eq!(ler_cota(r#"{"result":"Outro texto"}"#), None);
        assert_eq!(ler_cota("nada"), None);
        // Se um dia o texto disser o que resta, não pode virar o que foi usado.
        assert_eq!(ler_cota(r#"{"result":"Current session: 0% left"}"#), None);
    }
}
