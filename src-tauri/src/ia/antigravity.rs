//! Gemini pela assinatura: o programa oficial (Antigravity CLI, `agy`) no modo automático. Ele é um
//! agente com ferramentas, então cada chamada leva as próprias travas e uma pasta só com a imagem.
//! As saídas gravadas nos testes são reais (versão 1.6.1).

use super::programa::Saida;
use super::{ErroIa, Janela, JanelaCota, PedidoIa, RespostaIa, Situacao, TipoErroIa, limpar_mensagem};
use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const IMAGEM: &str = "mapa.jpg";
const ESQUEMA: &str = "esquema.json";
/// O programa encerra sozinho um pouco antes do nosso limite, e aí diz o motivo.
const FOLGA_DO_TEMPO: Duration = Duration::from_secs(10);

pub const COTA_ACABOU: &str =
    "A cota do Gemini acabou. Os locais já lidos estão salvos; continue quando ela renovar.";
pub const DEMOROU: &str = "O Gemini demorou demais para responder. Tente de novo ou escolha um modelo mais leve.";

fn com_barras(caminho: &Path) -> String {
    caminho.to_string_lossy().replace('\\', "/")
}

/// Pasta de uma leitura só, com a imagem e o esquema. Some quando a leitura termina.
pub struct PastaDeTrabalho(PathBuf);

impl PastaDeTrabalho {
    pub fn criar(base: &Path, jpeg: Option<&[u8]>, esquema: &Value) -> Result<Self, ErroIa> {
        static PROXIMA: AtomicU32 = AtomicU32::new(0);
        let agora = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis();
        let pasta = Self(base.join(format!("{agora}-{}", PROXIMA.fetch_add(1, Ordering::Relaxed))));
        let gravar = || {
            std::fs::create_dir_all(&pasta.0)?;
            std::fs::write(pasta.0.join(ESQUEMA), esquema.to_string())?;
            jpeg.map_or(Ok(()), |jpeg| std::fs::write(pasta.0.join(IMAGEM), jpeg))
        };
        gravar().map_err(|_| ErroIa::novo(TipoErroIa::Outro, "Não foi possível preparar a pasta da leitura."))?;
        Ok(pasta)
    }

    pub fn caminho(&self) -> &Path {
        &self.0
    }
}

impl Drop for PastaDeTrabalho {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// Fora de `C:\Users`: negar a leitura das pastas do usuário vale mais que permitir uma dentro delas.
pub fn base_de_trabalho() -> PathBuf {
    let dados = std::env::var_os("ProgramData").unwrap_or("C:\\ProgramData".into());
    Path::new(&dados).join("Croqui").join("leituras")
}

/// Os outros discos do computador (`L:/`), para negar a leitura deles.
pub fn outros_discos() -> Vec<String> {
    ('A'..='Z').filter(|letra| *letra != 'C').map(|letra| format!("{letra}:/")).filter(|d| Path::new(d).exists()).collect()
}

/// Valem só para a chamada; as configurações do usuário não mudam.
pub fn configuracoes(pasta: &Path, discos: &[String]) -> Value {
    let mut negar: Vec<String> =
        ["command(*)", "write_file(*)", "read_url(*)", "mcp(*)", "read_file(C:/Users)"].map(String::from).to_vec();
    negar.extend(discos.iter().map(|disco| format!("read_file({disco})")));
    json!({
        "useG1Credits": false,
        "permissions": { "allow": [format!("read_file({})", com_barras(pasta))], "deny": negar }
    })
}

pub fn argumentos(pedido: &PedidoIa, pasta: &Path, discos: &[String], tempo: Duration) -> Vec<String> {
    let abrir = if pedido.imagem.is_some() { format!("Abra a imagem {IMAGEM} desta pasta. ") } else { String::new() };
    let limite = tempo.saturating_sub(FOLGA_DO_TEMPO).as_secs().max(1);
    [
        "--model".into(),
        pedido.modelo.clone(),
        "--output-format".into(),
        "stream-json".into(),
        "--json-schema".into(),
        com_barras(&pasta.join(ESQUEMA)),
        "--settings".into(),
        configuracoes(pasta, discos).to_string(),
        "--sandbox".into(),
        "--disable-slash-commands".into(),
        "--print-timeout".into(),
        format!("{limite}s"),
        "-p".into(),
        format!("{}\n\n{abrir}{}", pedido.instrucoes, pedido.texto),
    ]
    .to_vec()
}

pub fn ler(saida: &Saida) -> Result<RespostaIa, ErroIa> {
    let resultado = saida
        .stdout
        .lines()
        .filter_map(|linha| serde_json::from_str::<Value>(linha).ok())
        .filter(|evento| evento["event"] == "result")
        .last()
        .map(|evento| evento["result"].clone())
        .unwrap_or_default();
    if resultado["status"] == "SUCCESS" {
        return if resultado["structured_output"].is_object() {
            Ok(RespostaIa { texto: resultado["structured_output"].to_string(), cota: None })
        } else {
            Err(ErroIa::novo(TipoErroIa::Resposta, "O Gemini não devolveu a leitura no formato pedido."))
        };
    }

    let erro: Value = saida
        .stderr
        .lines()
        .find_map(|linha| serde_json::from_str(linha.strip_prefix("AGY_ERROR: ")?).ok())
        .unwrap_or_default();
    let status = erro["status"].as_str().unwrap_or_default();
    let detalhe = erro["short_error"].as_str().or(resultado["error"].as_str()).unwrap_or_default();
    let tudo = format!("{} {detalhe}", saida.stderr).to_ascii_lowercase();
    Err(if status == "DEADLINE_EXCEEDED" {
        ErroIa::novo(TipoErroIa::Rede, DEMOROU)
    } else if status == "RESOURCE_EXHAUSTED" || tudo.contains("quota") {
        ErroIa::novo(TipoErroIa::Limite, COTA_ACABOU)
    } else if status == "UNAUTHENTICATED" || tudo.contains("authentication required") {
        ErroIa::novo(
            TipoErroIa::Chave,
            "O Antigravity está sem login. Abra um terminal, rode agy e entre com a sua conta Google.",
        )
    } else if detalhe.is_empty() {
        ErroIa::novo(TipoErroIa::Resposta, "O Antigravity fechou sem responder.")
    } else {
        ErroIa::novo(TipoErroIa::Resposta, format!("O Antigravity respondeu com erro: {}", limpar_mensagem(detalhe)))
    })
}

/// Saída de `agy login --status`: código 0 quando há login.
pub fn ler_situacao(saida: &Saida) -> Situacao {
    let texto = format!("{} {}", saida.stdout, saida.stderr).to_ascii_lowercase();
    match saida.codigo {
        Some(0) if texto.contains("api key") => Situacao::LoginApi,
        Some(0) if texto.contains("google oauth") => Situacao::Pronto,
        Some(1) => Situacao::SemLogin,
        _ => Situacao::Desconhecido,
    }
}

/// Saída de `agy usage --json`. O Claude dentro do Antigravity tem uma cota separada da do Gemini.
pub fn ler_cota(stdout: &str, modelo: &str) -> Option<Vec<JanelaCota>> {
    let dados: Value = serde_json::from_str(stdout).ok()?;
    let grupo = if modelo.starts_with("claude") || modelo.starts_with("gpt") { "3p" } else { "gemini" };
    let baldes: Vec<&Value> =
        dados["command"]["data"]["groups"].as_array()?.iter().filter_map(|g| g["buckets"].as_array()).flatten().collect();
    let ler = |sufixo: &str, janela: Janela| {
        let balde = baldes.iter().find(|b| b["id"] == format!("{grupo}-{sufixo}"))?;
        let usado = (1.0 - balde["remaining_fraction"].as_f64()?) * 100.0;
        let renova = balde["reset_time"].as_str().map(str::to_string);
        Some(JanelaCota { janela, usado: (usado * 10.0).round() / 10.0, renova })
    };
    let cota: Vec<_> = [ler("5h", Janela::Sessao), ler("weekly", Janela::Semana)].into_iter().flatten().collect();
    (!cota.is_empty()).then_some(cota)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ia::{ImagemDoPedido, Provedor};

    const LEITURA: &str = include_str!("gravadas/agy_leitura.jsonl");
    const TEMPO: &str = include_str!("gravadas/agy_tempo.txt");
    const USO: &str = include_str!("gravadas/agy_uso.json");

    fn pedido(com_imagem: bool) -> PedidoIa {
        PedidoIa {
            provedor: Provedor::Gemini,
            conexao: crate::ia::Conexao::Assinatura,
            modelo: "gemini-helium-low".into(),
            instrucoes: "INSTRUCOES".into(),
            texto: "TEXTO".into(),
            imagem: com_imagem.then(|| ImagemDoPedido { caminho: "C:/m/a.jpg".into(), colunas: 4, linhas: 3 }),
            esquema: json!({ "type": "object" }),
        }
    }

    fn saida(codigo: i32, stdout: &str, stderr: &str) -> Saida {
        Saida { codigo: Some(codigo), stdout: stdout.into(), stderr: stderr.into() }
    }

    fn erro(stderr: &str) -> (TipoErroIa, String) {
        let erro = ler(&saida(3, "", stderr)).unwrap_err();
        (erro.tipo, erro.mensagem)
    }

    #[test]
    fn configuracoes_negam_tudo_menos_a_pasta() {
        assert_eq!(
            configuracoes(Path::new("C:\\ProgramData\\Croqui\\leituras\\a1"), &["L:/".into()]),
            json!({ "useG1Credits": false, "permissions": {
                "allow": ["read_file(C:/ProgramData/Croqui/leituras/a1)"],
                "deny": ["command(*)", "write_file(*)", "read_url(*)", "mcp(*)", "read_file(C:/Users)", "read_file(L:/)"]
            } })
        );
    }

    #[test]
    fn argumentos_do_agy() {
        let args = argumentos(&pedido(true), Path::new("C:/t/a1"), &[], Duration::from_secs(180));
        let depois = |nome: &str| args[args.iter().position(|x| x == nome).unwrap() + 1].as_str();
        assert_eq!(depois("--model"), "gemini-helium-low");
        assert_eq!(depois("--output-format"), "stream-json");
        assert_eq!(depois("--json-schema"), "C:/t/a1/esquema.json");
        assert_eq!(depois("--print-timeout"), "170s");
        assert_eq!(serde_json::from_str::<Value>(depois("--settings")).unwrap(), configuracoes(Path::new("C:/t/a1"), &[]));
        assert!(args.contains(&"--sandbox".to_string()) && args.contains(&"--disable-slash-commands".to_string()));
        assert_eq!(args[args.len() - 2..], ["-p", "INSTRUCOES\n\nAbra a imagem mapa.jpg desta pasta. TEXTO"]);
        assert!(!args.iter().any(|a| a.contains("dangerously")));

        let sem = argumentos(&pedido(false), Path::new("C:/t/a1"), &[], Duration::from_secs(180));
        assert_eq!(sem.last().unwrap(), "INSTRUCOES\n\nTEXTO");
    }

    #[test]
    fn pasta_tem_so_a_imagem_e_o_esquema_e_some_no_fim() {
        let base = tempfile::tempdir().unwrap();
        let pasta = PastaDeTrabalho::criar(base.path(), Some(b"jpeg"), &json!({ "a": 1 })).unwrap();
        let outra = PastaDeTrabalho::criar(base.path(), None, &json!({})).unwrap();
        assert_ne!(pasta.caminho(), outra.caminho());
        let mut nomes: Vec<_> =
            std::fs::read_dir(pasta.caminho()).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
        nomes.sort();
        assert_eq!(nomes, ["esquema.json", "mapa.jpg"]);
        drop((pasta, outra));
        assert_eq!(std::fs::read_dir(base.path()).unwrap().count(), 0);
    }

    #[test]
    fn pasta_de_trabalho_fica_fora_das_pastas_do_usuario() {
        assert!(!com_barras(&base_de_trabalho()).to_ascii_lowercase().starts_with("c:/users"));
        assert!(!outros_discos().contains(&"C:/".to_string()));
    }

    #[test]
    fn le_a_resposta() {
        let resposta = ler(&saida(0, LEITURA, "")).unwrap();
        assert_eq!(serde_json::from_str::<Value>(&resposta.texto).unwrap()["descricao"], "Uma igreja.");
        assert_eq!(resposta.cota, None);
    }

    #[test]
    fn erros_do_agy() {
        assert_eq!(erro(TEMPO), (TipoErroIa::Rede, DEMOROU.into()));
        let cota = r#"AGY_ERROR: {"short_error":"out of quota","status":"RESOURCE_EXHAUSTED"}"#;
        assert_eq!(erro(cota), (TipoErroIa::Limite, COTA_ACABOU.into()));
        let sem_login = "O Antigravity está sem login. Abra um terminal, rode agy e entre com a sua conta Google.";
        assert_eq!(erro("error: authentication required"), (TipoErroIa::Chave, sem_login.into()));
        assert_eq!(erro(""), (TipoErroIa::Resposta, "O Antigravity fechou sem responder.".into()));
        let sem_objeto = r#"{"event":"result","result":{"status":"SUCCESS","response":"oi"}}"#;
        assert_eq!(ler(&saida(0, sem_objeto, "")).unwrap_err().tipo, TipoErroIa::Resposta);
    }

    #[test]
    fn situacao_do_login() {
        assert_eq!(ler_situacao(&saida(0, "Signed in (Google OAuth).", "")), Situacao::Pronto);
        assert_eq!(ler_situacao(&saida(1, "Not signed in.", "")), Situacao::SemLogin);
        assert_eq!(ler_situacao(&saida(0, "Signed in (Gemini API key).", "")), Situacao::LoginApi);
        assert_eq!(ler_situacao(&saida(0, "Outro texto", "")), Situacao::Desconhecido);
    }

    #[test]
    fn cota_do_grupo_do_modelo() {
        assert_eq!(
            ler_cota(USO, "gemini-helium-low").unwrap(),
            [
                JanelaCota { janela: Janela::Sessao, usado: 5.0, renova: Some("2026-12-21T16:15:37Z".into()) },
                JanelaCota { janela: Janela::Semana, usado: 1.0, renova: Some("2026-12-28T11:15:37Z".into()) },
            ]
        );
        assert_eq!(
            ler_cota(USO, "claude-sonnet-5-5-medium").unwrap()[0],
            JanelaCota { janela: Janela::Sessao, usado: 0.0, renova: None }
        );
        assert_eq!(ler_cota("{}", "gemini-helium-low"), None);
    }
}
