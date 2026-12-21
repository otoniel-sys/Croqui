//! Adaptador do Gemini (`generateContent`). Formato conferido na referência atual do Google.
//! A chave vai no cabeçalho `x-goog-api-key`, nunca em `?key=` na URL.

use super::{ErroIa, MAX_TOKENS, PedidoIa, Provedor, Requisicao, TipoErroIa, erro_por_status, mensagem_do_provedor};
use serde_json::{Value, json};

const BASE: &str = "https://generativelanguage.googleapis.com/v1beta/models";
/// Motivos de parada que querem dizer "o Gemini não quis responder".
const RECUSAS: [&str; 5] = ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"];

fn cabecalhos_base(chave: &str) -> Vec<(String, String)> {
    vec![("x-goog-api-key".into(), chave.into())]
}

pub fn montar(pedido: &PedidoIa, chave: &str, imagem_b64: Option<&str>) -> Requisicao {
    let mut partes = Vec::new();
    if let Some(dados) = imagem_b64 {
        partes.push(json!({ "inlineData": { "mimeType": "image/jpeg", "data": dados } }));
    }
    partes.push(json!({ "text": pedido.texto }));
    let corpo = json!({
        "systemInstruction": { "parts": [{ "text": pedido.instrucoes }] },
        "contents": [{ "role": "user", "parts": partes }],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseJsonSchema": pedido.esquema,
            "maxOutputTokens": MAX_TOKENS,
        },
    });
    let mut cabecalhos = cabecalhos_base(chave);
    cabecalhos.push(("content-type".into(), "application/json".into()));
    Requisicao {
        metodo: "POST",
        url: format!("{BASE}/{}:generateContent", pedido.modelo),
        cabecalhos,
        corpo: Some(corpo),
    }
}

/// O Gemini responde a uma chave inválida com 400 (`API_KEY_INVALID`), não com 401: sem isto, a
/// leitura do banco seguiria errando em todos os locais em vez de parar no primeiro.
fn erro_http(status: u16, corpo: &str) -> ErroIa {
    let chave_invalida = status == 400
        && serde_json::from_str::<Value>(corpo).is_ok_and(|valor| {
            valor["error"]["details"]
                .as_array()
                .is_some_and(|detalhes| detalhes.iter().any(|d| d["reason"] == "API_KEY_INVALID"))
        });
    let status = if chave_invalida { 401 } else { status };
    erro_por_status(Provedor::Gemini, status, &mensagem_do_provedor(corpo))
}

fn resposta_invalida() -> ErroIa {
    ErroIa::novo(TipoErroIa::Resposta, "O Gemini devolveu uma resposta que o Croqui não entendeu.")
}

fn recusa() -> ErroIa {
    ErroIa::novo(TipoErroIa::Recusa, "O Gemini recusou ler este mapa.")
}

/// Soma os `text` do primeiro candidato, sem as partes de raciocínio (`thought: true`).
pub fn ler(status: u16, corpo: &str) -> Result<String, ErroIa> {
    if status != 200 {
        return Err(erro_http(status, corpo));
    }
    let valor: Value = serde_json::from_str(corpo).map_err(|_| resposta_invalida())?;
    if valor["promptFeedback"]["blockReason"].is_string() {
        return Err(recusa());
    }
    let candidato = &valor["candidates"][0];
    let motivo = candidato["finishReason"].as_str().unwrap_or_default();
    if motivo == "MAX_TOKENS" {
        return Err(ErroIa::novo(TipoErroIa::Resposta, "A resposta do Gemini veio cortada."));
    }
    if RECUSAS.contains(&motivo) {
        return Err(recusa());
    }
    let partes = candidato["content"]["parts"].as_array().ok_or_else(resposta_invalida)?;
    let texto: String = partes
        .iter()
        .filter(|parte| parte["thought"] != true)
        .filter_map(|parte| parte["text"].as_str())
        .collect();
    if texto.trim().is_empty() {
        return Err(ErroIa::novo(TipoErroIa::Resposta, "O Gemini não devolveu texto."));
    }
    Ok(texto)
}

pub fn requisicao_modelos(chave: &str) -> Requisicao {
    Requisicao { metodo: "GET", url: format!("{BASE}?pageSize=1000"), cabecalhos: cabecalhos_base(chave), corpo: None }
}

/// Só os `gemini-…` que geram texto, sem o prefixo `models/`.
pub fn ler_modelos(status: u16, corpo: &str) -> Result<Vec<String>, ErroIa> {
    if status != 200 {
        return Err(erro_http(status, corpo));
    }
    let valor: Value = serde_json::from_str(corpo).map_err(|_| resposta_invalida())?;
    let modelos = valor["models"].as_array().ok_or_else(resposta_invalida)?;
    Ok(modelos
        .iter()
        .filter(|m| {
            m["supportedGenerationMethods"].as_array().is_some_and(|metodos| metodos.iter().any(|x| x == "generateContent"))
        })
        .filter_map(|m| m["name"].as_str())
        .map(|nome| nome.trim_start_matches("models/"))
        .filter(|nome| nome.starts_with("gemini-"))
        .map(str::to_string)
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ia::ImagemDoPedido;

    const CHAVE: &str = "AIzaCHAVE-DE-TESTE";

    fn pedido() -> PedidoIa {
        PedidoIa {
            provedor: Provedor::Gemini,
            conexao: crate::ia::Conexao::Api,
            modelo: "gemini-x-pro".into(),
            instrucoes: "Leia o mapa.".into(),
            texto: "Este mapa tem 2 colunas e 1 linhas.".into(),
            imagem: Some(ImagemDoPedido { caminho: "C:/m/a.jpg".into(), colunas: 2, linhas: 1 }),
            esquema: json!({ "type": "object", "properties": {}, "additionalProperties": false }),
        }
    }

    #[test]
    fn gemini_chave_vai_no_cabecalho_e_nao_na_url() {
        let req = montar(&pedido(), CHAVE, Some("QUJD"));
        assert_eq!(req.cabecalho("x-goog-api-key"), Some(CHAVE));
        assert!(!req.url.contains(CHAVE) && !req.url.contains("key="), "{}", req.url);
        assert!(!serde_json::to_string(&req.corpo).unwrap().contains(CHAVE));
        let modelos = requisicao_modelos(CHAVE);
        assert!(!modelos.url.contains(CHAVE) && !modelos.url.contains("key="));
        assert_eq!(modelos.cabecalho("x-goog-api-key"), Some(CHAVE));
    }

    #[test]
    fn montar_manda_imagem_antes_do_texto_e_o_esquema() {
        let p = pedido();
        let req = montar(&p, CHAVE, Some("QUJD"));
        assert_eq!(req.url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-x-pro:generateContent");
        let corpo = req.corpo.unwrap();
        assert_eq!(corpo["systemInstruction"]["parts"][0]["text"], "Leia o mapa.");
        let partes = &corpo["contents"][0]["parts"];
        assert_eq!(partes[0]["inlineData"]["mimeType"], "image/jpeg");
        assert_eq!(partes[0]["inlineData"]["data"], "QUJD");
        assert_eq!(partes[1]["text"], p.texto.as_str());
        assert_eq!(corpo["generationConfig"]["responseMimeType"], "application/json");
        assert_eq!(corpo["generationConfig"]["responseJsonSchema"], p.esquema);
        assert_eq!(corpo["generationConfig"]["maxOutputTokens"], 16000);
    }

    #[test]
    fn ler_resposta_ok_junta_as_partes_sem_o_raciocinio() {
        let texto = ler(200, include_str!("gravadas/gemini_ok.json")).unwrap();
        assert!(texto.starts_with("{\"descricao\""), "{texto}");
        let _: Value = serde_json::from_str(&texto).unwrap();
    }

    #[test]
    fn ler_cortada_vira_erro_de_resposta() {
        let erro = ler(200, include_str!("gravadas/gemini_cortada.json")).unwrap_err();
        assert_eq!(erro, ErroIa::novo(TipoErroIa::Resposta, "A resposta do Gemini veio cortada."));
    }

    #[test]
    fn pedido_bloqueado_ou_safety_vira_recusa() {
        assert_eq!(ler(200, include_str!("gravadas/gemini_bloqueada.json")).unwrap_err().tipo, TipoErroIa::Recusa);
        let safety = r#"{"candidates":[{"content":{"parts":[]},"finishReason":"SAFETY"}]}"#;
        assert_eq!(ler(200, safety).unwrap_err().tipo, TipoErroIa::Recusa);
    }

    #[test]
    fn ler_401_vira_erro_de_chave() {
        let corpo = r#"{"error":{"code":403,"message":"API key not valid.","status":"PERMISSION_DENIED"}}"#;
        assert_eq!(ler(403, corpo).unwrap_err().tipo, TipoErroIa::Chave);
    }

    #[test]
    fn chave_invalida_vem_como_400_e_vira_erro_de_chave() {
        let corpo = include_str!("gravadas/gemini_400_chave.json");
        assert_eq!(ler(400, corpo).unwrap_err().tipo, TipoErroIa::Chave);
        assert_eq!(ler_modelos(400, corpo).unwrap_err().tipo, TipoErroIa::Chave);
        let outro_400 = r#"{"error":{"code":400,"message":"Invalid JSON payload.","status":"INVALID_ARGUMENT"}}"#;
        assert_eq!(ler(400, outro_400).unwrap_err().tipo, TipoErroIa::Resposta);
    }

    #[test]
    fn gemini_modelos_filtra_quem_nao_gera_conteudo() {
        assert_eq!(
            ler_modelos(200, include_str!("gravadas/gemini_modelos.json")).unwrap(),
            vec!["gemini-x-pro", "gemini-x-flash"]
        );
    }
}
