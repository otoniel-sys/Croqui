//! Biblioteca: imagens das pastas do usuário, miniaturas e configuração.
//! Nunca altera nem apaga arquivos das pastas do usuário.

use crate::ia::Provedor;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::UNIX_EPOCH;

/// Extensões aceitas, em minúsculas (as mesmas de `FORMATOS_IMAGEM` na interface).
const FORMATOS: [&str; 4] = ["png", "jpg", "jpeg", "webp"];
/// Lado maior da miniatura, em pixels.
const LADO_MINIATURA: u32 = 256;
/// Memória máxima para abrir uma imagem: um battlemap de 14.000 px cabe.
pub(crate) const MEMORIA_MAXIMA: u64 = 1 << 30;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImagemDaPasta {
    /// Caminho completo, sempre com `/`.
    pub caminho: String,
    pub largura_px: u32,
    pub altura_px: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Categoria {
    Mapas,
    Tokens,
    Props,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PastaBiblioteca {
    pub caminho: String,
    pub categoria: Categoria,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Config {
    pub versao: u32,
    pub pastas: Vec<PastaBiblioteca>,
    /// Caminhos das imagens e dos mapas favoritos.
    pub favoritos: Vec<String>,
    /// Meus mapas: os que o usuário salvou ou abriu. Configurações antigas não têm este campo.
    #[serde(default)]
    pub mapas: Vec<MapaSalvo>,
    /// Provedor que lê o banco e modelo escolhido para cada um. Configurações antigas não têm.
    #[serde(default)]
    pub ia: ConfigIa,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ConfigIa {
    pub provedor: Option<Provedor>,
    /// Modelos da API. Chave = `Provedor::id()`.
    pub modelos: BTreeMap<String, String>,
    /// `assinatura` ou `api`, para quem já escolheu.
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub conexoes: BTreeMap<String, String>,
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub modelos_assinatura: BTreeMap<String, String>,
    /// Modelo da assinatura para gerar mapas, para quem escolheu um.
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub modelos_gerar: BTreeMap<String, String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MapaSalvo {
    /// Caminho do `.mapa.json`, sempre com `/`.
    pub caminho: String,
    pub nome: String,
    /// Última vez que foi salvo ou aberto, em milissegundos desde 1970.
    pub aberto_em: u64,
}

impl Default for Config {
    fn default() -> Self {
        Config { versao: 1, pastas: Vec::new(), favoritos: Vec::new(), mapas: Vec::new(), ia: ConfigIa::default() }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct ConfigLida {
    pub config: Config,
    /// Mensagem para o usuário quando algo foi recuperado.
    pub aviso: Option<String>,
}

pub(crate) fn com_barras(caminho: &Path) -> String {
    caminho.to_string_lossy().replace('\\', "/")
}

fn e_imagem(caminho: &Path) -> bool {
    caminho
        .extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| FORMATOS.contains(&ext.to_lowercase().as_str()))
}

/// Imagens da pasta e das subpastas, ordenadas por caminho. Arquivos cujo cabeçalho não abre
/// ficam de fora.
pub fn listar_imagens_em(pasta: &Path) -> Result<Vec<ImagemDaPasta>, String> {
    if !pasta.is_dir() {
        return Err(format!("Pasta não encontrada: {}", com_barras(pasta)));
    }
    let mut imagens = Vec::new();
    let mut pendentes = vec![pasta.to_path_buf()];
    while let Some(atual) = pendentes.pop() {
        // Uma subpasta sem permissão de leitura não impede o resto.
        let Ok(entradas) = fs::read_dir(&atual) else { continue };
        for entrada in entradas.flatten() {
            let caminho = entrada.path();
            // `file_type` não segue atalhos (links e junções): um atalho para a pasta-mãe
            // faria a leitura dar voltas.
            let Ok(tipo) = entrada.file_type() else { continue };
            if tipo.is_dir() {
                pendentes.push(caminho);
            } else if tipo.is_file() && e_imagem(&caminho) {
                let tamanho = abrir_leitor(&caminho).ok().and_then(|leitor| leitor.into_dimensions().ok());
                if let Some((largura_px, altura_px)) = tamanho {
                    imagens.push(ImagemDaPasta { caminho: com_barras(&caminho), largura_px, altura_px });
                }
            }
        }
    }
    imagens.sort_by(|a, b| a.caminho.cmp(&b.caminho));
    Ok(imagens)
}

/// Acima disto (em bytes, já aberta), a imagem é aberta uma de cada vez: a interface pede até
/// 3 miniaturas juntas, e 3 battlemaps de 14.000 px passariam de 2 GB.
const MEMORIA_IMAGEM_GRANDE: u64 = 128 << 20;

/// Só uma imagem grande aberta por vez.
pub(crate) static VEZ_DAS_GRANDES: Mutex<()> = Mutex::new(());

pub(crate) fn precisa_esperar_a_vez(largura: u32, altura: u32) -> bool {
    u64::from(largura) * u64::from(altura) * 4 > MEMORIA_IMAGEM_GRANDE
}

/// Abre a imagem pelo conteúdo, não pela extensão: um PNG salvo como `.jpg` também serve.
pub(crate) fn abrir_leitor(caminho: &Path) -> std::io::Result<image::ImageReader<std::io::BufReader<fs::File>>> {
    image::ImageReader::open(caminho)?.with_guessed_format()
}

/// FNV-1a de 64 bits: nome estável para o arquivo da miniatura.
pub(crate) fn fnv1a(bytes: &[u8]) -> u64 {
    bytes.iter().fold(0xcbf2_9ce4_8422_2325, |hash, byte| {
        (hash ^ u64::from(*byte)).wrapping_mul(0x0100_0000_01b3)
    })
}

/// Cria (ou reaproveita) a miniatura PNG da imagem e devolve o caminho dela. Mudar o arquivo
/// original (tamanho ou data) gera uma miniatura nova.
pub fn criar_miniatura(origem: &Path, pasta_cache: &Path) -> Result<PathBuf, String> {
    let erro = |motivo: String| format!("Não foi possível criar a miniatura de {}: {motivo}", com_barras(origem));
    let dados = fs::metadata(origem).map_err(|e| erro(e.to_string()))?;
    let modificado = dados
        .modified()
        .ok()
        .and_then(|data| data.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |duracao| duracao.as_nanos());
    let chave = fnv1a(format!("{}|{}|{}", com_barras(origem), dados.len(), modificado).as_bytes());
    let destino = pasta_cache.join(format!("{chave:016x}.png"));
    if destino.exists() {
        return Ok(destino);
    }

    let (largura, altura) = abrir_leitor(origem)
        .map_err(|e| erro(e.to_string()))?
        .into_dimensions()
        .map_err(|e| erro(e.to_string()))?;
    // Se outra miniatura falhou com a vez na mão, a trava continua servindo.
    let _vez = precisa_esperar_a_vez(largura, altura)
        .then(|| VEZ_DAS_GRANDES.lock().unwrap_or_else(|travada| travada.into_inner()));

    let mut leitor = abrir_leitor(origem).map_err(|e| erro(e.to_string()))?;
    let mut limites = image::Limits::default();
    limites.max_alloc = Some(MEMORIA_MAXIMA);
    leitor.limits(limites);
    let imagem = leitor.decode().map_err(|e| erro(e.to_string()))?;
    let miniatura = imagem.thumbnail(LADO_MINIATURA, LADO_MINIATURA);
    drop(imagem);

    // Grava ao lado e troca: fechar o app no meio não deixa uma miniatura cortada no cache.
    fs::create_dir_all(pasta_cache).map_err(|e| erro(e.to_string()))?;
    let temporario = pasta_cache.join(format!("{chave:016x}.png.tmp"));
    miniatura
        .save_with_format(&temporario, image::ImageFormat::Png)
        .map_err(|e| erro(e.to_string()))?;
    fs::rename(&temporario, &destino).map_err(|e| erro(e.to_string()))?;
    Ok(destino)
}

/// Lê a configuração. Sem arquivo, começa vazia. Arquivo danificado é guardado ao lado como
/// `biblioteca.corrompida.json` e a configuração recomeça, com aviso.
///
/// Se o arquivo existe mas não abre (bloqueado, sem permissão), devolve erro: recomeçar vazia
/// faria a próxima gravação apagar as pastas e os favoritos.
pub fn ler_config_de(arquivo: &Path) -> Result<ConfigLida, String> {
    let bytes = match fs::read(arquivo) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            return Ok(ConfigLida { config: Config::default(), aviso: None });
        }
        Err(e) => return Err(format!("Não foi possível ler as configurações da biblioteca: {e}")),
    };
    let lida = std::str::from_utf8(&bytes).ok().and_then(|texto| serde_json::from_str(texto).ok());
    match lida {
        Some(config) => Ok(ConfigLida { config, aviso: None }),
        None => {
            let guardado = arquivo.with_file_name("biblioteca.corrompida.json");
            let _ = fs::rename(arquivo, guardado);
            Ok(ConfigLida {
                config: Config::default(),
                aviso: Some("As configurações da biblioteca estavam danificadas e foram recomeçadas.".into()),
            })
        }
    }
}

/// Grava num arquivo temporário e troca pelo antigo: uma falha no meio não perde a configuração.
pub fn salvar_config_em(arquivo: &Path, config: &Config) -> Result<(), String> {
    let erro = |e: std::io::Error| format!("Não foi possível guardar a biblioteca: {e}");
    if let Some(pasta) = arquivo.parent() {
        fs::create_dir_all(pasta).map_err(erro)?;
    }
    let texto = serde_json::to_string_pretty(config).map_err(|e| e.to_string())?;
    let temporario = arquivo.with_extension("json.tmp");
    fs::write(&temporario, texto).map_err(erro)?;
    fs::rename(&temporario, arquivo).map_err(erro)
}

#[cfg(test)]
mod testes {
    use super::*;
    use image::RgbaImage;
    use std::fs;
    use std::path::Path;

    fn criar_png(caminho: &Path, largura: u32, altura: u32) {
        fs::create_dir_all(caminho.parent().unwrap()).unwrap();
        RgbaImage::new(largura, altura).save(caminho).unwrap();
    }

    #[test]
    fn lista_imagens_de_subpastas_com_tamanho() {
        let raiz = tempfile::tempdir().unwrap();
        criar_png(&raiz.path().join("Porão  duplo").join("Zumbi de Sangue.png"), 300, 200);
        image::RgbImage::new(140, 140).save(raiz.path().join("mesa.jpg")).unwrap();

        let imagens = listar_imagens_em(raiz.path()).unwrap();

        assert_eq!(imagens.len(), 2);
        // Ordenado por caminho: "Porão  duplo/..." vem antes de "mesa.jpg" ('P' < 'm').
        assert!(imagens[0].caminho.ends_with("Porão  duplo/Zumbi de Sangue.png"));
        assert_eq!((imagens[0].largura_px, imagens[0].altura_px), (300, 200));
        assert!(imagens[1].caminho.ends_with("mesa.jpg"));
        assert_eq!((imagens[1].largura_px, imagens[1].altura_px), (140, 140));
        assert!(!imagens[0].caminho.contains('\\'));
    }

    #[test]
    fn ignora_arquivos_que_nao_sao_imagem() {
        let raiz = tempfile::tempdir().unwrap();
        fs::write(raiz.path().join("notas.txt"), "texto").unwrap();
        fs::write(raiz.path().join("quebrada.png"), "não é png").unwrap();
        criar_png(&raiz.path().join("boa.png"), 10, 10);

        let imagens = listar_imagens_em(raiz.path()).unwrap();

        assert_eq!(imagens.len(), 1);
        assert!(imagens[0].caminho.ends_with("boa.png"));
    }

    #[test]
    fn pasta_inexistente_da_erro_em_portugues() {
        let raiz = tempfile::tempdir().unwrap();
        let erro = listar_imagens_em(&raiz.path().join("sumiu")).unwrap_err();
        assert!(erro.contains("não encontrada"), "{erro}");
    }

    #[test]
    fn miniatura_tem_no_maximo_256_e_e_reaproveitada() {
        let raiz = tempfile::tempdir().unwrap();
        let origem = raiz.path().join("mapa.png");
        criar_png(&origem, 1000, 500);
        let cache = raiz.path().join("cache");

        let primeira = criar_miniatura(&origem, &cache).unwrap();
        assert_eq!(image::image_dimensions(&primeira).unwrap(), (256, 128));
        let gravada_em = fs::metadata(&primeira).unwrap().modified().unwrap();

        let segunda = criar_miniatura(&origem, &cache).unwrap();
        assert_eq!(primeira, segunda);
        assert_eq!(fs::metadata(&segunda).unwrap().modified().unwrap(), gravada_em);
    }

    #[test]
    fn miniatura_de_arquivo_quebrado_da_erro() {
        let raiz = tempfile::tempdir().unwrap();
        let origem = raiz.path().join("quebrada.png");
        fs::write(&origem, "não é png").unwrap();
        assert!(criar_miniatura(&origem, &raiz.path().join("cache")).is_err());
    }

    #[test]
    fn config_sem_mapas_le_lista_vazia() {
        let raiz = tempfile::tempdir().unwrap();
        let arquivo = raiz.path().join("biblioteca.json");
        fs::write(&arquivo, r#"{ "versao": 1, "pastas": [], "favoritos": ["C:/a.png"] }"#).unwrap();

        let lida = ler_config_de(&arquivo).unwrap();

        assert_eq!(lida.aviso, None);
        assert!(lida.config.mapas.is_empty());
        assert_eq!(lida.config.favoritos, vec!["C:/a.png".to_string()]);
    }

    #[test]
    fn config_sem_ia_le_padrao() {
        let raiz = tempfile::tempdir().unwrap();
        let arquivo = raiz.path().join("biblioteca.json");
        fs::write(&arquivo, r#"{ "versao": 1, "pastas": [], "favoritos": [] }"#).unwrap();

        let lida = ler_config_de(&arquivo).unwrap();

        assert_eq!(lida.config.ia, ConfigIa::default());
        assert_eq!(lida.config.ia.provedor, None);
        assert!(lida.config.ia.modelos.is_empty());
    }

    #[test]
    fn config_ia_ida_e_volta_em_camel_case() {
        let mut config = Config::default();
        config.ia.provedor = Some(Provedor::Claude);
        config.ia.modelos.insert("claude".into(), "claude-opus-5-5".into());

        let texto = serde_json::to_string(&config).unwrap();
        assert!(texto.contains(r#""ia":{"provedor":"claude","modelos":{"claude":"claude-opus-5-5"}}"#), "{texto}");
        assert_eq!(serde_json::from_str::<Config>(&texto).unwrap(), config);
    }

    #[test]
    fn config_de_ia_sem_assinatura_abre_e_nao_ganha_campos() {
        let antiga = r#"{"provedor":"gemini","modelos":{"gemini":"gemini-3.8-flash"}}"#;
        let mut ia: ConfigIa = serde_json::from_str(antiga).unwrap();
        assert!(ia.conexoes.is_empty() && ia.modelos_assinatura.is_empty());
        assert_eq!(serde_json::to_string(&ia).unwrap(), antiga);

        ia.conexoes.insert("claude".into(), "assinatura".into());
        ia.modelos_assinatura.insert("claude".into(), "opus".into());
        let texto = serde_json::to_string(&ia).unwrap();
        assert!(texto.contains(r#""conexoes":{"claude":"assinatura"},"modelosAssinatura":{"claude":"opus"}"#), "{texto}");
        assert_eq!(serde_json::from_str::<ConfigIa>(&texto).unwrap(), ia);
    }

    #[test]
    fn config_de_ia_guarda_o_modelo_para_gerar() {
        let texto = r#"{"provedor":"claude","modelos":{},"modelosGerar":{"claude":"haiku"}}"#;
        let ia: ConfigIa = serde_json::from_str(texto).unwrap();
        assert_eq!(serde_json::to_string(&ia).unwrap(), texto);
    }

    #[test]
    fn mapa_salvo_usa_camel_case_no_json() {
        let mapa = MapaSalvo { caminho: "C:/m/a.mapa.json".into(), nome: "A".into(), aberto_em: 5 };
        let texto = serde_json::to_string(&mapa).unwrap();
        assert!(texto.contains("\"abertoEm\":5"), "{texto}");
    }

    #[test]
    fn config_ida_e_volta() {
        let raiz = tempfile::tempdir().unwrap();
        let arquivo = raiz.path().join("config").join("biblioteca.json");
        let config = Config {
            versao: 1,
            pastas: vec![PastaBiblioteca { caminho: "C:/Mapas".into(), categoria: Categoria::Mapas }],
            favoritos: vec!["C:/Mapas/porao.png".into()],
            mapas: vec![MapaSalvo { caminho: "C:/m/Mansao.mapa.json".into(), nome: "Mansão".into(), aberto_em: 1_700_000_000_000 }],
            ia: ConfigIa::default(),
        };

        salvar_config_em(&arquivo, &config).unwrap();
        let lida = ler_config_de(&arquivo).unwrap();

        assert_eq!(lida.config, config);
        assert_eq!(lida.aviso, None);
    }

    #[test]
    fn config_ausente_vira_padrao() {
        let raiz = tempfile::tempdir().unwrap();
        let lida = ler_config_de(&raiz.path().join("biblioteca.json")).unwrap();
        assert_eq!(lida.config, Config::default());
        assert_eq!(lida.config.versao, 1);
        assert_eq!(lida.aviso, None);
    }

    #[test]
    fn config_corrompida_vira_padrao_e_e_guardada_ao_lado() {
        let raiz = tempfile::tempdir().unwrap();
        let arquivo = raiz.path().join("biblioteca.json");
        fs::write(&arquivo, "{lixo").unwrap();

        let lida = ler_config_de(&arquivo).unwrap();

        assert_eq!(lida.config, Config::default());
        assert!(lida.aviso.is_some());
        assert!(raiz.path().join("biblioteca.corrompida.json").exists());
    }

    #[test]
    fn imagem_com_extensao_trocada_entra_na_lista() {
        let raiz = tempfile::tempdir().unwrap();
        // PNG salvo como .jpg, comum em imagens baixadas da internet.
        let png = raiz.path().join("verdadeiro.png");
        criar_png(&png, 30, 20);
        fs::rename(&png, raiz.path().join("disfarcado.jpg")).unwrap();

        let imagens = listar_imagens_em(raiz.path()).unwrap();

        assert_eq!(imagens.len(), 1);
        assert_eq!((imagens[0].largura_px, imagens[0].altura_px), (30, 20));
    }

    #[cfg(windows)]
    #[test]
    fn juncao_para_a_pasta_mae_nao_trava_a_leitura() {
        let raiz = tempfile::tempdir().unwrap();
        criar_png(&raiz.path().join("sub").join("a.png"), 10, 10);
        let juncao = raiz.path().join("sub").join("volta");
        let criada = std::process::Command::new("cmd")
            .args(["/C", "mklink", "/J"])
            .arg(&juncao)
            .arg(raiz.path())
            .output()
            .unwrap();
        assert!(criada.status.success(), "mklink falhou: {criada:?}");

        let imagens = listar_imagens_em(raiz.path()).unwrap();

        assert_eq!(imagens.len(), 1);
    }

    #[test]
    fn config_com_bytes_invalidos_e_guardada_ao_lado_com_aviso() {
        let raiz = tempfile::tempdir().unwrap();
        let arquivo = raiz.path().join("biblioteca.json");
        fs::write(&arquivo, [0x7b, 0xff, 0xfe, 0x7d]).unwrap();

        let lida = ler_config_de(&arquivo).unwrap();

        assert_eq!(lida.config, Config::default());
        assert!(lida.aviso.is_some());
        assert!(raiz.path().join("biblioteca.corrompida.json").exists());
    }

    #[test]
    fn config_que_nao_abre_da_erro_em_vez_de_recomecar_vazia() {
        let raiz = tempfile::tempdir().unwrap();
        // Uma pasta no lugar do arquivo: a leitura falha sem ser "arquivo não existe".
        let arquivo = raiz.path().join("biblioteca.json");
        fs::create_dir(&arquivo).unwrap();

        assert!(ler_config_de(&arquivo).is_err());
        assert!(arquivo.is_dir());
    }

    #[test]
    fn imagem_grande_espera_a_vez() {
        // 3 battlemaps de 14.000 px abertos juntos passariam de 2 GB.
        assert!(precisa_esperar_a_vez(14_000, 14_000));
        assert!(precisa_esperar_a_vez(8_000, 8_000));
        assert!(!precisa_esperar_a_vez(4_000, 4_000));
    }
}
