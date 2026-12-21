//! Adaptador do Claude (Messages API). Formato conferido na documentação atual da Anthropic.

use super::{ErroIa, MAX_TOKENS, PedidoIa, Provedor, Requisicao, TipoErroIa, erro_por_status, mensagem_do_provedor};
use serde_json::{Value, json};

const URL_MENSAGENS: &str = "https://api.anthropic.com/v1/messages";
const URL_MODELOS: &str = "https://api.anthropic.com/v1/models?limit=100";
const VERSAO_API: &str = "2026-10-21";
const BETA_FALLBACK: &str = "server-side-fallback-2026-07-01";
/// Modelos que aceitam `fallbacks: "default"`: se o modelo recusar ler o mapa, a própria API
/// tenta de novo com outro modelo, na mesma chamada.
const COM_FALLBACK: [&str; 5] =
    ["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"];

fn cabecalhos_base(chave: &str) -> Vec<(String, String)> {
    vec![("x-api-key".into(), chave.into()), ("anthropic-version".into(), VERSAO_API.into())]
}

pub fn montar(pedido: &PedidoIa, chave: &str, imagem_b64: Option<&str>) -> Requisicao {
    let mut conteudo = Vec::new();
    if let Some(dados) = imagem_b64 {
        conteudo.push(json!({
            "type": "image",
            "source": { "type": "base64", "media_type": "image/jpeg", "data": dados }
        }));
    }
    conteudo.push(json!({ "type": "text", "text": pedido.texto }));

    let mut corpo = json!({
        "model": pedido.modelo,
        "max_tokens": MAX_TOKENS,
        "system": pedido.instrucoes,
        "messages": [{ "role": "user", "content": conteudo }],
        "output_config": { "format": { "type": "json_schema", "schema": pedido.esquema } },
    });
    let mut cabecalhos = cabecalhos_base(chave);
    cabecalhos.push(("content-type".into(), "application/json".into()));
    if COM_FALLBACK.contains(&pedido.modelo.as_str()) {
        cabecalhos.push(("anthropic-beta".into(), BETA_FALLBACK.into()));
        corpo["fallbacks"] = json!("default");
    }
    Requisicao { metodo: "POST", url: URL_MENSAGENS.into(), cabecalhos, corpo: Some(corpo) }
}

fn resposta_invalida() -> ErroIa {
    ErroIa::novo(TipoErroIa::Resposta, "O Claude devolveu uma resposta que o Croqui não entendeu.")
}

/// Devolve o texto da resposta: a soma dos blocos `text` (os de `thinking` e `fallback` ficam de fora).
pub fn ler(status: u16, corpo: &str) -> Result<String, ErroIa> {
    if status != 200 {
        return Err(erro_por_status(Provedor::Claude, status, &mensagem_do_provedor(corpo)));
    }
    let valor: Value = serde_json::from_str(corpo).map_err(|_| resposta_invalida())?;
    match valor["stop_reason"].as_str() {
        Some("refusal") => return Err(ErroIa::novo(TipoErroIa::Recusa, "O Claude recusou ler este mapa.")),
        Some("max_tokens") => return Err(ErroIa::novo(TipoErroIa::Resposta, "A resposta do Claude veio cortada.")),
        _ => {}
    }
    let blocos = valor["content"].as_array().ok_or_else(resposta_invalida)?;
    let texto: String = blocos
        .iter()
        .filter(|bloco| bloco["type"] == "text")
        .filter_map(|bloco| bloco["text"].as_str())
        .collect();
    if texto.trim().is_empty() {
        return Err(ErroIa::novo(TipoErroIa::Resposta, "O Claude não devolveu texto."));
    }
    Ok(texto)
}

pub fn requisicao_modelos(chave: &str) -> Requisicao {
    Requisicao { metodo: "GET", url: URL_MODELOS.into(), cabecalhos: cabecalhos_base(chave), corpo: None }
}

pub fn ler_modelos(status: u16, corpo: &str) -> Result<Vec<String>, ErroIa> {
    if status != 200 {
        return Err(erro_por_status(Provedor::Claude, status, &mensagem_do_provedor(corpo)));
    }
    let valor: Value = serde_json::from_str(corpo).map_err(|_| resposta_invalida())?;
    let modelos = valor["data"].as_array().ok_or_else(resposta_invalida)?;
    Ok(modelos.iter().filter_map(|m| m["id"].as_str()).map(str::to_string).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ia::ImagemDoPedido;

    const CHAVE: &str = "sk-ant-CHAVE-DE-TESTE";

    fn pedido(modelo: &str) -> PedidoIa {
        PedidoIa {
            provedor: Provedor::Claude,
            conexao: crate::ia::Conexao::Api,
            modelo: modelo.into(),
            instrucoes: "Leia o mapa.".into(),
            texto: "Este mapa tem 2 colunas e 1 linhas.".into(),
            imagem: Some(ImagemDoPedido { caminho: "C:/m/a.jpg".into(), colunas: 2, linhas: 1 }),
            esquema: json!({ "type": "object", "properties": {}, "additionalProperties": false }),
        }
    }

    #[test]
    fn montar_poe_a_chave_so_no_cabecalho() {
        let req = montar(&pedido("claude-opus-5-5"), CHAVE, Some("QUJD"));
        assert_eq!(req.cabecalho("x-api-key"), Some(CHAVE));
        assert_eq!(req.cabecalho("anthropic-version"), Some("2026-10-21"));
        assert!(!req.url.contains(CHAVE));
        assert!(!serde_json::to_string(&req.corpo).unwrap().contains(CHAVE));
    }

    #[test]
    fn montar_manda_imagem_antes_do_texto_e_o_esquema() {
        let p = pedido("claude-opus-5-5");
        let req = montar(&p, CHAVE, Some("QUJD"));
        let corpo = req.corpo.unwrap();
        assert_eq!(req.metodo, "POST");
        assert_eq!(corpo["model"], "claude-opus-5-5");
        assert_eq!(corpo["max_tokens"], 16000);
        assert_eq!(corpo["system"], "Leia o mapa.");
        let conteudo = &corpo["messages"][0]["content"];
        assert_eq!(conteudo[0]["type"], "image");
        assert_eq!(conteudo[0]["source"]["media_type"], "image/jpeg");
        assert_eq!(conteudo[0]["source"]["data"], "QUJD");
        assert_eq!(conteudo[1]["text"], p.texto.as_str());
        assert_eq!(corpo["output_config"]["format"]["type"], "json_schema");
        assert_eq!(corpo["output_config"]["format"]["schema"], p.esquema);
    }

    #[test]
    fn montar_sem_imagem_manda_so_o_texto() {
        let corpo = montar(&pedido("claude-opus-5-5"), CHAVE, None).corpo.unwrap();
        let conteudo = corpo["messages"][0]["content"].as_array().unwrap();
        assert_eq!(conteudo.len(), 1);
        assert_eq!(conteudo[0]["type"], "text");
    }

    #[test]
    fn opus_5_5_leva_fallback_e_haiku_nao() {
        let com = montar(&pedido("claude-opus-5-5"), CHAVE, None);
        assert_eq!(com.cabecalho("anthropic-beta"), Some("server-side-fallback-2026-07-01"));
        assert_eq!(com.corpo.unwrap()["fallbacks"], "default");

        let sem = montar(&pedido("claude-haiku-5-5"), CHAVE, None);
        assert_eq!(sem.cabecalho("anthropic-beta"), None);
        assert!(sem.corpo.unwrap().get("fallbacks").is_none());
    }

    #[test]
    fn ler_resposta_ok_devolve_o_texto_json() {
        let texto = ler(200, include_str!("gravadas/claude_ok.json")).unwrap();
        assert!(texto.starts_with("{\"descricao\""), "{texto}");
        let _: Value = serde_json::from_str(&texto).unwrap();
    }

    #[test]
    fn ler_recusa_vira_erro_de_recusa() {
        let erro = ler(200, include_str!("gravadas/claude_recusa.json")).unwrap_err();
        assert_eq!(erro, ErroIa::novo(TipoErroIa::Recusa, "O Claude recusou ler este mapa."));
    }

    #[test]
    fn ler_cortada_vira_erro_de_resposta() {
        let erro = ler(200, include_str!("gravadas/claude_cortada.json")).unwrap_err();
        assert_eq!(erro, ErroIa::novo(TipoErroIa::Resposta, "A resposta do Claude veio cortada."));
    }

    #[test]
    fn ler_401_vira_erro_de_chave() {
        let erro = ler(401, include_str!("gravadas/claude_401.json")).unwrap_err();
        assert_eq!(erro.tipo, TipoErroIa::Chave);
    }

    #[test]
    fn ler_corpo_que_nao_e_json_vira_erro_de_resposta() {
        assert_eq!(ler(200, "<html>").unwrap_err().tipo, TipoErroIa::Resposta);
    }

    #[test]
    fn modelos_usam_a_chave_no_cabecalho_e_devolvem_os_ids() {
        let req = requisicao_modelos(CHAVE);
        assert_eq!(req.metodo, "GET");
        assert_eq!(req.cabecalho("x-api-key"), Some(CHAVE));
        assert!(!req.url.contains(CHAVE));
        assert_eq!(
            ler_modelos(200, include_str!("gravadas/claude_modelos.json")).unwrap(),
            vec!["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]
        );
        assert_eq!(ler_modelos(401, include_str!("gravadas/claude_401.json")).unwrap_err().tipo, TipoErroIa::Chave);
    }
}
