//! Adaptador do GPT (Responses API da OpenAI). Formato conferido no guia atual de Structured Outputs.

use super::{ErroIa, MAX_TOKENS, PedidoIa, Provedor, Requisicao, TipoErroIa, erro_por_status, mensagem_do_provedor};
use serde_json::{Value, json};

const URL_RESPOSTAS: &str = "https://api.openai.com/v1/responses";
const URL_MODELOS: &str = "https://api.openai.com/v1/models";
/// Modelos `gpt-…` que não servem para ler uma imagem e devolver texto.
const FORA_DA_LISTA: [&str; 6] = ["audio", "realtime", "transcribe", "tts", "image", "search"];

fn cabecalhos_base(chave: &str) -> Vec<(String, String)> {
    vec![("authorization".into(), format!("Bearer {chave}"))]
}

pub fn montar(pedido: &PedidoIa, chave: &str, imagem_b64: Option<&str>) -> Requisicao {
    let mut conteudo = Vec::new();
    if let Some(dados) = imagem_b64 {
        conteudo.push(json!({ "type": "input_image", "image_url": format!("data:image/jpeg;base64,{dados}") }));
    }
    conteudo.push(json!({ "type": "input_text", "text": pedido.texto }));
    let corpo = json!({
        "model": pedido.modelo,
        "instructions": pedido.instrucoes,
        "input": [{ "role": "user", "content": conteudo }],
        "text": { "format": { "type": "json_schema", "name": "leitura", "schema": pedido.esquema, "strict": true } },
        "max_output_tokens": MAX_TOKENS,
    });
    let mut cabecalhos = cabecalhos_base(chave);
    cabecalhos.push(("content-type".into(), "application/json".into()));
    Requisicao { metodo: "POST", url: URL_RESPOSTAS.into(), cabecalhos, corpo: Some(corpo) }
}

fn resposta_invalida() -> ErroIa {
    ErroIa::novo(TipoErroIa::Resposta, "O GPT devolveu uma resposta que o Croqui não entendeu.")
}

/// Soma os `output_text` das mensagens; um conteúdo `refusal` vira recusa.
pub fn ler(status: u16, corpo: &str) -> Result<String, ErroIa> {
    if status != 200 {
        return Err(erro_por_status(Provedor::Openai, status, &mensagem_do_provedor(corpo)));
    }
    let valor: Value = serde_json::from_str(corpo).map_err(|_| resposta_invalida())?;
    if valor["status"] == "incomplete" {
        return Err(ErroIa::novo(TipoErroIa::Resposta, "A resposta do GPT veio cortada."));
    }
    let saida = valor["output"].as_array().ok_or_else(resposta_invalida)?;
    let partes: Vec<&Value> = saida
        .iter()
        .filter(|item| item["type"] == "message")
        .filter_map(|item| item["content"].as_array())
        .flatten()
        .collect();
    if partes.iter().any(|parte| parte["type"] == "refusal") {
        return Err(ErroIa::novo(TipoErroIa::Recusa, "O GPT recusou ler este mapa."));
    }
    let texto: String = partes
        .iter()
        .filter(|parte| parte["type"] == "output_text")
        .filter_map(|parte| parte["text"].as_str())
        .collect();
    if texto.trim().is_empty() {
        return Err(ErroIa::novo(TipoErroIa::Resposta, "O GPT não devolveu texto."));
    }
    Ok(texto)
}

pub fn requisicao_modelos(chave: &str) -> Requisicao {
    Requisicao { metodo: "GET", url: URL_MODELOS.into(), cabecalhos: cabecalhos_base(chave), corpo: None }
}

/// Os `gpt-…` de texto, do mais novo para o mais antigo pelo nome (ordem alfabética decrescente).
pub fn ler_modelos(status: u16, corpo: &str) -> Result<Vec<String>, ErroIa> {
    if status != 200 {
        return Err(erro_por_status(Provedor::Openai, status, &mensagem_do_provedor(corpo)));
    }
    let valor: Value = serde_json::from_str(corpo).map_err(|_| resposta_invalida())?;
    let modelos = valor["data"].as_array().ok_or_else(resposta_invalida)?;
    let mut ids: Vec<String> = modelos
        .iter()
        .filter_map(|m| m["id"].as_str())
        .filter(|id| id.starts_with("gpt-") && !FORA_DA_LISTA.iter().any(|palavra| id.contains(palavra)))
        .map(str::to_string)
        .collect();
    ids.sort_by(|a, b| b.cmp(a));
    Ok(ids)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ia::ImagemDoPedido;

    const CHAVE: &str = "sk-proj-CHAVE-DE-TESTE";

    fn pedido() -> PedidoIa {
        PedidoIa {
            provedor: Provedor::Openai,
            conexao: crate::ia::Conexao::Api,
            modelo: "gpt-x".into(),
            instrucoes: "Leia o mapa.".into(),
            texto: "Este mapa tem 2 colunas e 1 linhas.".into(),
            imagem: Some(ImagemDoPedido { caminho: "C:/m/a.jpg".into(), colunas: 2, linhas: 1 }),
            esquema: json!({ "type": "object", "properties": {}, "additionalProperties": false }),
        }
    }

    #[test]
    fn openai_chave_so_no_authorization() {
        let req = montar(&pedido(), CHAVE, Some("QUJD"));
        assert_eq!(req.cabecalho("authorization"), Some("Bearer sk-proj-CHAVE-DE-TESTE"));
        assert!(!req.url.contains(CHAVE));
        assert!(!serde_json::to_string(&req.corpo).unwrap().contains(CHAVE));
        assert_eq!(requisicao_modelos(CHAVE).cabecalho("authorization"), Some("Bearer sk-proj-CHAVE-DE-TESTE"));
    }

    #[test]
    fn montar_manda_imagem_antes_do_texto_e_o_esquema_estrito() {
        let p = pedido();
        let corpo = montar(&p, CHAVE, Some("QUJD")).corpo.unwrap();
        assert_eq!(corpo["model"], "gpt-x");
        assert_eq!(corpo["instructions"], "Leia o mapa.");
        let conteudo = &corpo["input"][0]["content"];
        assert_eq!(conteudo[0]["type"], "input_image");
        assert_eq!(conteudo[0]["image_url"], "data:image/jpeg;base64,QUJD");
        assert_eq!(conteudo[1]["type"], "input_text");
        assert_eq!(conteudo[1]["text"], p.texto.as_str());
        let formato = &corpo["text"]["format"];
        assert_eq!(formato["type"], "json_schema");
        assert_eq!(formato["name"], "leitura");
        assert_eq!(formato["strict"], true);
        assert_eq!(formato["schema"], p.esquema);
        assert_eq!(corpo["max_output_tokens"], 16000);
    }

    #[test]
    fn ler_resposta_ok_devolve_o_texto_json() {
        let texto = ler(200, include_str!("gravadas/openai_ok.json")).unwrap();
        assert!(texto.starts_with("{\"descricao\""), "{texto}");
    }

    #[test]
    fn ler_incompleta_vira_erro_de_resposta() {
        let erro = ler(200, include_str!("gravadas/openai_incompleta.json")).unwrap_err();
        assert_eq!(erro, ErroIa::novo(TipoErroIa::Resposta, "A resposta do GPT veio cortada."));
    }

    #[test]
    fn ler_recusa_vira_erro_de_recusa() {
        assert_eq!(ler(200, include_str!("gravadas/openai_recusa.json")).unwrap_err().tipo, TipoErroIa::Recusa);
    }

    #[test]
    fn ler_401_vira_erro_de_chave() {
        let corpo = r#"{"error":{"message":"Incorrect API key provided: sk-proj-****abcd.","type":"invalid_request_error","code":"invalid_api_key"}}"#;
        assert_eq!(ler(401, corpo).unwrap_err().tipo, TipoErroIa::Chave);
    }

    #[test]
    fn openai_modelos_filtra_audio_e_ordena() {
        assert_eq!(
            ler_modelos(200, include_str!("gravadas/openai_modelos.json")).unwrap(),
            vec!["gpt-y", "gpt-x-mini", "gpt-x"]
        );
    }
}
