//! IA do usuário (Claude, Gemini ou GPT): chaves no cofre do Windows e chamadas aos provedores.
//! Toda chamada sai daqui; a chave nunca volta para a interface, e nenhuma mensagem de erro a leva.
//!
//! A interface manda um pedido neutro (`PedidoIa`); o adaptador do provedor monta a requisição,
//! `enviar` faz o HTTP e o adaptador lê a resposta, devolvendo só o texto.

pub mod antigravity;
pub mod assinatura;
pub mod claude;
pub mod claude_code;
pub mod cofre;
pub mod gemini;
pub mod imagem;
pub mod openai;
pub mod programa;

use base64::Engine;
use cofre::{Cofre, CofreWindows};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::time::Duration;

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Hash, Debug, PartialOrd, Ord)]
#[serde(rename_all = "lowercase")]
pub enum Provedor {
    Claude,
    Gemini,
    Openai,
}

impl Provedor {
    pub const TODOS: [Provedor; 3] = [Provedor::Claude, Provedor::Gemini, Provedor::Openai];

    /// Nome no cofre e na configuração.
    pub fn id(self) -> &'static str {
        match self {
            Provedor::Claude => "claude",
            Provedor::Gemini => "gemini",
            Provedor::Openai => "openai",
        }
    }

    /// Nome para o usuário.
    pub fn nome(self) -> &'static str {
        match self {
            Provedor::Claude => "Claude",
            Provedor::Gemini => "Gemini",
            Provedor::Openai => "GPT",
        }
    }
}

#[derive(Serialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum TipoErroIa {
    /// Chave ausente ou recusada: a fila de leitura para.
    Chave,
    /// Limite de uso do provedor: a fila de leitura para.
    Limite,
    Rede,
    Recusa,
    Resposta,
    Outro,
}

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ErroIa {
    pub tipo: TipoErroIa,
    pub mensagem: String,
}

impl ErroIa {
    pub fn novo(tipo: TipoErroIa, mensagem: impl Into<String>) -> Self {
        ErroIa { tipo, mensagem: mensagem.into() }
    }
}

/// Como o Croqui fala com o provedor: pelo programa oficial, com o plano do usuário, ou pela API.
#[derive(Deserialize, Serialize, Clone, Copy, PartialEq, Debug, Default)]
#[serde(rename_all = "lowercase")]
pub enum Conexao {
    Assinatura,
    #[default]
    Api,
}

#[derive(Serialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Janela {
    /// As 5 horas.
    Sessao,
    Semana,
}

#[derive(Serialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct JanelaCota {
    pub janela: Janela,
    /// De 0 a 100.
    pub usado: f64,
    /// Quando renova, como o programa informou: segundos desde 1970, data ISO ou "Dec 21, 12:50pm".
    pub renova: Option<String>,
}

#[derive(Serialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct RespostaIa {
    pub texto: String,
    /// Só quando o programa informa a cota junto com a resposta.
    pub cota: Option<Vec<JanelaCota>>,
}

/// Login do programa oficial.
#[derive(Serialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Situacao {
    Pronto,
    SemLogin,
    NaoEncontrado,
    /// Logado por chave de API, que é cobrada à parte.
    LoginApi,
    Desconhecido,
}

#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PedidoIa {
    pub provedor: Provedor,
    #[serde(default)]
    pub conexao: Conexao,
    pub modelo: String,
    /// Vai como `system` / `instructions`.
    pub instrucoes: String,
    /// Mensagem do usuário.
    pub texto: String,
    pub imagem: Option<ImagemDoPedido>,
    /// JSON Schema da resposta.
    pub esquema: serde_json::Value,
}

#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImagemDoPedido {
    pub caminho: String,
    pub colunas: u32,
    pub linhas: u32,
}

/// Uma requisição HTTP já montada pelo adaptador.
#[derive(Debug, Clone)]
pub struct Requisicao {
    pub metodo: &'static str,
    pub url: String,
    pub cabecalhos: Vec<(String, String)>,
    pub corpo: Option<serde_json::Value>,
}

#[cfg(test)]
impl Requisicao {
    pub fn cabecalho(&self, nome: &str) -> Option<&str> {
        self.cabecalhos.iter().find(|(n, _)| n.eq_ignore_ascii_case(nome)).map(|(_, v)| v.as_str())
    }
}

pub const MAX_TOKENS: u32 = 16000;
pub const TEMPO_LIMITE: Duration = Duration::from_secs(180);
/// Tamanho máximo do trecho da mensagem do provedor mostrado ao usuário.
const MAX_MENSAGEM_PROVEDOR: usize = 200;
const FORMATOS_IMAGEM: [&str; 4] = ["png", "jpg", "jpeg", "webp"];

/// Tira da mensagem qualquer coisa que pareça uma chave (`sk-…`, `AIza…`) e corta em 200 caracteres.
pub fn limpar_mensagem(texto: &str) -> String {
    let mut limpo = String::new();
    let mut resto = texto;
    loop {
        let proximo = ["sk-", "AIza"].iter().filter_map(|marca| resto.find(marca)).min();
        let Some(inicio) = proximo else {
            limpo.push_str(resto);
            break;
        };
        limpo.push_str(&resto[..inicio]);
        let depois = &resto[inicio..];
        let fim = depois
            .char_indices()
            .find(|(_, c)| !(c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == '*' || *c == '.'))
            .map_or(depois.len(), |(i, _)| i);
        limpo.push_str("[chave]");
        resto = &depois[fim..];
    }
    let cortado: String = limpo.chars().take(MAX_MENSAGEM_PROVEDOR).collect();
    if cortado.len() < limpo.len() { format!("{cortado}…") } else { cortado }
}

/// `error.message` do corpo de erro (formato comum aos três provedores); vazio se não houver.
pub fn mensagem_do_provedor(corpo: &str) -> String {
    let valor: serde_json::Value = serde_json::from_str(corpo).unwrap_or_default();
    let erro = if valor.is_array() { &valor[0]["error"] } else { &valor["error"] };
    erro["message"].as_str().unwrap_or_default().to_string()
}

pub fn erro_por_status(provedor: Provedor, status: u16, mensagem_do_provedor: &str) -> ErroIa {
    let nome = provedor.nome();
    match status {
        401 | 403 => ErroIa::novo(
            TipoErroIa::Chave,
            format!("A chave do {nome} foi recusada. Confira em Configurações de IA."),
        ),
        429 => ErroIa::novo(
            TipoErroIa::Limite,
            format!("O {nome} recusou por limite de uso. Espere um pouco e tente de novo."),
        ),
        500..=599 => ErroIa::novo(
            TipoErroIa::Outro,
            format!("O {nome} está fora do ar ou sobrecarregado. Tente de novo mais tarde."),
        ),
        _ => {
            let detalhe = limpar_mensagem(mensagem_do_provedor);
            let mensagem = if detalhe.is_empty() {
                format!("O {nome} respondeu com erro {status}.")
            } else {
                format!("O {nome} respondeu com erro {status}: {detalhe}")
            };
            ErroIa::novo(TipoErroIa::Resposta, mensagem)
        }
    }
}

/// Faz o HTTP. O erro de rede nunca é repassado (ele pode citar a URL ou cabeçalhos).
async fn enviar(req: Requisicao, provedor: Provedor) -> Result<(u16, String), ErroIa> {
    let nome = provedor.nome();
    let sem_conexao = || ErroIa::novo(TipoErroIa::Rede, format!("Sem conexão com o {nome}. Confira a internet."));
    let cliente = reqwest::Client::builder().timeout(TEMPO_LIMITE).build().map_err(|_| sem_conexao())?;
    let mut construtor = match req.metodo {
        "GET" => cliente.get(&req.url),
        _ => cliente.post(&req.url),
    };
    for (nome_cabecalho, valor) in &req.cabecalhos {
        construtor = construtor.header(nome_cabecalho, valor);
    }
    if let Some(corpo) = &req.corpo {
        construtor = construtor.json(corpo);
    }
    let resposta = construtor.send().await.map_err(|e| {
        if e.is_timeout() {
            ErroIa::novo(TipoErroIa::Rede, format!("O {nome} demorou demais para responder. Tente de novo."))
        } else {
            sem_conexao()
        }
    })?;
    let status = resposta.status().as_u16();
    let texto = resposta.text().await.map_err(|_| sem_conexao())?;
    Ok((status, texto))
}

fn montar_para(pedido: &PedidoIa, chave: &str, imagem_b64: Option<&str>) -> Requisicao {
    match pedido.provedor {
        Provedor::Claude => claude::montar(pedido, chave, imagem_b64),
        Provedor::Gemini => gemini::montar(pedido, chave, imagem_b64),
        Provedor::Openai => openai::montar(pedido, chave, imagem_b64),
    }
}

fn ler_para(provedor: Provedor, status: u16, corpo: &str) -> Result<String, ErroIa> {
    match provedor {
        Provedor::Claude => claude::ler(status, corpo),
        Provedor::Gemini => gemini::ler(status, corpo),
        Provedor::Openai => openai::ler(status, corpo),
    }
}

fn requisicao_modelos_para(provedor: Provedor, chave: &str) -> Requisicao {
    match provedor {
        Provedor::Claude => claude::requisicao_modelos(chave),
        Provedor::Gemini => gemini::requisicao_modelos(chave),
        Provedor::Openai => openai::requisicao_modelos(chave),
    }
}

fn ler_modelos_para(provedor: Provedor, status: u16, corpo: &str) -> Result<Vec<String>, ErroIa> {
    match provedor {
        Provedor::Claude => claude::ler_modelos(status, corpo),
        Provedor::Gemini => gemini::ler_modelos(status, corpo),
        Provedor::Openai => openai::ler_modelos(status, corpo),
    }
}

async fn em_segundo_plano<T: Send + 'static>(
    tarefa: impl FnOnce() -> Result<T, ErroIa> + Send + 'static,
) -> Result<T, ErroIa> {
    tauri::async_runtime::spawn_blocking(tarefa)
        .await
        .map_err(|_| ErroIa::novo(TipoErroIa::Outro, "Erro interno ao falar com a IA."))?
}

/// Lê a chave do cofre; sem chave, a mensagem diz o que fazer.
async fn chave_de(provedor: Provedor, sem_chave: String) -> Result<String, ErroIa> {
    em_segundo_plano(move || match CofreWindows.ler(provedor) {
        Ok(Some(chave)) => Ok(chave),
        Ok(None) => Err(ErroIa::novo(TipoErroIa::Chave, sem_chave)),
        Err(mensagem) => Err(ErroIa::novo(TipoErroIa::Outro, mensagem)),
    })
    .await
}

fn imagem_valida(caminho: &str) -> bool {
    let caminho = Path::new(caminho);
    let extensao = caminho.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase);
    extensao.is_some_and(|e| FORMATOS_IMAGEM.contains(&e.as_str())) && caminho.is_file()
}

/// Lista os modelos que a chave pode usar.
#[tauri::command]
pub async fn testar_ia(provedor: Provedor) -> Result<Vec<String>, ErroIa> {
    let chave = chave_de(provedor, format!("Guarde a chave do {} antes de testar.", provedor.nome())).await?;
    let req = requisicao_modelos_para(provedor, &chave);
    let (status, corpo) = enviar(req, provedor).await?;
    ler_modelos_para(provedor, status, &corpo)
}

async fn preparar_imagem(imagem: Option<ImagemDoPedido>) -> Result<Option<Vec<u8>>, ErroIa> {
    let Some(imagem) = imagem else { return Ok(None) };
    if !imagem_valida(&imagem.caminho) {
        return Err(ErroIa::novo(TipoErroIa::Outro, "A imagem do mapa não foi encontrada."));
    }
    em_segundo_plano(move || {
        imagem::preparar_para_ia(Path::new(&imagem.caminho), imagem.colunas, imagem.linhas)
            .map(Some)
            .map_err(|mensagem| ErroIa::novo(TipoErroIa::Outro, mensagem))
    })
    .await
}

/// Manda o pedido pela conexão escolhida e devolve o texto da resposta. Nunca troca de conexão sozinho.
#[tauri::command]
pub async fn pedir_ia(pedido: PedidoIa) -> Result<RespostaIa, ErroIa> {
    let provedor = pedido.provedor;
    if pedido.conexao == Conexao::Assinatura {
        let jpeg = preparar_imagem(pedido.imagem.clone()).await?;
        return em_segundo_plano(move || assinatura::pedir(&pedido, jpeg.as_deref())).await;
    }
    let chave = chave_de(provedor, format!("Guarde a chave do {} em Configurações de IA.", provedor.nome())).await?;
    let jpeg = preparar_imagem(pedido.imagem.clone()).await?;
    let imagem_b64 = jpeg.map(|jpeg| base64::engine::general_purpose::STANDARD.encode(jpeg));
    let req = montar_para(&pedido, &chave, imagem_b64.as_deref());
    let (status, corpo) = enviar(req, provedor).await?;
    ler_para(provedor, status, &corpo).map(|texto| RespostaIa { texto, cota: None })
}

/// Login do programa oficial do provedor. Não gasta tokens.
#[tauri::command]
pub async fn situacao_assinatura(provedor: Provedor) -> Situacao {
    em_segundo_plano(move || Ok(assinatura::situacao(provedor))).await.unwrap_or(Situacao::Desconhecido)
}

/// Cota do plano já usada; `None` se não deu para saber. Não gasta tokens.
#[tauri::command]
pub async fn cota_ia(provedor: Provedor, modelo: String) -> Option<Vec<JanelaCota>> {
    em_segundo_plano(move || Ok(assinatura::cota(provedor, &modelo))).await.unwrap_or(None)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn provedor_vira_texto_minusculo_no_json() {
        assert_eq!(serde_json::to_string(&Provedor::Openai).unwrap(), "\"openai\"");
        assert_eq!(serde_json::from_str::<Provedor>("\"claude\"").unwrap(), Provedor::Claude);
        assert_eq!(Provedor::Openai.nome(), "GPT");
    }

    #[test]
    fn pedido_sem_conexao_vai_pela_api() {
        let pedido = |conexao: &str| {
            let texto = format!(r#"{{"provedor":"claude",{conexao}"modelo":"m","instrucoes":"","texto":"","imagem":null,"esquema":{{}}}}"#);
            serde_json::from_str::<PedidoIa>(&texto).unwrap().conexao
        };
        assert_eq!(pedido(""), Conexao::Api);
        assert_eq!(pedido(r#""conexao":"assinatura","#), Conexao::Assinatura);
    }

    #[test]
    fn situacao_e_cota_no_formato_da_interface() {
        assert_eq!(serde_json::to_string(&Situacao::SemLogin).unwrap(), "\"semLogin\"");
        let cota = JanelaCota { janela: Janela::Sessao, usado: 20.0, renova: None };
        assert_eq!(serde_json::to_string(&cota).unwrap(), r#"{"janela":"sessao","usado":20.0,"renova":null}"#);
    }

    #[test]
    fn erro_por_status_cobre_401_429_529_e_400() {
        assert_eq!(erro_por_status(Provedor::Claude, 401, "").tipo, TipoErroIa::Chave);
        assert_eq!(erro_por_status(Provedor::Gemini, 403, "").tipo, TipoErroIa::Chave);
        let limite = erro_por_status(Provedor::Openai, 429, "");
        assert_eq!(limite.tipo, TipoErroIa::Limite);
        assert_eq!(limite.mensagem, "O GPT recusou por limite de uso. Espere um pouco e tente de novo.");
        assert_eq!(erro_por_status(Provedor::Claude, 529, "").tipo, TipoErroIa::Outro);
        assert_eq!(erro_por_status(Provedor::Claude, 500, "").tipo, TipoErroIa::Outro);
        let pedido_ruim = erro_por_status(Provedor::Claude, 400, "max_tokens: too large");
        assert_eq!(pedido_ruim.tipo, TipoErroIa::Resposta);
        assert_eq!(pedido_ruim.mensagem, "O Claude respondeu com erro 400: max_tokens: too large");
    }

    #[test]
    fn nenhuma_mensagem_de_erro_contem_a_chave() {
        let provedor_ecoando = "Incorrect API key provided: sk-ant-SEGREDO123. Also AIzaSEGREDO456 here";
        for status in [400, 401, 403, 404, 429, 500, 529] {
            for provedor in Provedor::TODOS {
                let erro = erro_por_status(provedor, status, provedor_ecoando);
                assert!(!erro.mensagem.contains("SEGREDO"), "{status}: {}", erro.mensagem);
            }
        }
    }

    #[test]
    fn limpar_mensagem_corta_textos_longos() {
        let longa = "a".repeat(500);
        let limpa = limpar_mensagem(&longa);
        assert_eq!(limpa.chars().count(), 201);
        assert!(limpa.ends_with('…'));
        assert_eq!(limpar_mensagem("modelo não existe"), "modelo não existe");
    }

    #[test]
    fn mensagem_do_provedor_le_error_message() {
        assert_eq!(
            mensagem_do_provedor(r#"{"type":"error","error":{"type":"invalid_request_error","message":"bad"}}"#),
            "bad"
        );
        assert_eq!(mensagem_do_provedor(r#"[{"error":{"code":400,"message":"gemini bad"}}]"#), "gemini bad");
        assert_eq!(mensagem_do_provedor("<html>502</html>"), "");
    }

    #[test]
    fn imagem_valida_exige_extensao_de_imagem_e_arquivo() {
        let raiz = tempfile::tempdir().unwrap();
        let png = raiz.path().join("a.PNG");
        std::fs::write(&png, "x").unwrap();
        let txt = raiz.path().join("a.txt");
        std::fs::write(&txt, "x").unwrap();
        assert!(imagem_valida(&png.to_string_lossy()));
        assert!(!imagem_valida(&txt.to_string_lossy()));
        assert!(!imagem_valida(&raiz.path().join("sumiu.png").to_string_lossy()));
    }
}
