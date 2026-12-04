//! Biblioteca: imagens das pastas do usuário, miniaturas e configuração.
//! Nunca altera nem apaga arquivos das pastas do usuário.

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

/// Extensões aceitas, em minúsculas (as mesmas de `FORMATOS_IMAGEM` na interface).
const FORMATOS: [&str; 4] = ["png", "jpg", "jpeg", "webp"];
/// Lado maior da miniatura, em pixels.
const LADO_MINIATURA: u32 = 256;
/// Memória máxima para abrir uma imagem: um battlemap de 14.000 px cabe.
const MEMORIA_MAXIMA: u64 = 1 << 30;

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
    /// Caminhos das imagens favoritas.
    pub favoritos: Vec<String>,
}

impl Default for Config {
    fn default() -> Self {
        Config { versao: 1, pastas: Vec::new(), favoritos: Vec::new() }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct ConfigLida {
    pub config: Config,
    /// Mensagem para o usuário quando algo foi recuperado.
    pub aviso: Option<String>,
}

fn com_barras(caminho: &Path) -> String {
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
            if caminho.is_dir() {
                pendentes.push(caminho);
            } else if e_imagem(&caminho) {
                if let Ok((largura_px, altura_px)) = image::image_dimensions(&caminho) {
                    imagens.push(ImagemDaPasta { caminho: com_barras(&caminho), largura_px, altura_px });
                }
            }
        }
    }
    imagens.sort_by(|a, b| a.caminho.cmp(&b.caminho));
    Ok(imagens)
}

/// FNV-1a de 64 bits: nome estável para o arquivo da miniatura.
fn fnv1a(bytes: &[u8]) -> u64 {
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

    let mut leitor = image::ImageReader::open(origem)
        .and_then(|leitor| leitor.with_guessed_format())
        .map_err(|e| erro(e.to_string()))?;
    let mut limites = image::Limits::default();
    limites.max_alloc = Some(MEMORIA_MAXIMA);
    leitor.limits(limites);
    let imagem = leitor.decode().map_err(|e| erro(e.to_string()))?;

    fs::create_dir_all(pasta_cache).map_err(|e| erro(e.to_string()))?;
    imagem
        .thumbnail(LADO_MINIATURA, LADO_MINIATURA)
        .save(&destino)
        .map_err(|e| erro(e.to_string()))?;
    Ok(destino)
}

/// Lê a configuração. Sem arquivo, começa vazia. Arquivo danificado é guardado ao lado como
/// `biblioteca.corrompida.json` e a configuração recomeça, com aviso.
pub fn ler_config_de(arquivo: &Path) -> ConfigLida {
    let Ok(texto) = fs::read_to_string(arquivo) else {
        return ConfigLida { config: Config::default(), aviso: None };
    };
    match serde_json::from_str(&texto) {
        Ok(config) => ConfigLida { config, aviso: None },
        Err(_) => {
            let guardado = arquivo.with_file_name("biblioteca.corrompida.json");
            let _ = fs::rename(arquivo, guardado);
            ConfigLida {
                config: Config::default(),
                aviso: Some("As configurações da biblioteca estavam danificadas e foram recomeçadas.".into()),
            }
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
    fn config_ida_e_volta() {
        let raiz = tempfile::tempdir().unwrap();
        let arquivo = raiz.path().join("config").join("biblioteca.json");
        let config = Config {
            versao: 1,
            pastas: vec![PastaBiblioteca { caminho: "C:/Mapas".into(), categoria: Categoria::Mapas }],
            favoritos: vec!["C:/Mapas/porao.png".into()],
        };

        salvar_config_em(&arquivo, &config).unwrap();
        let lida = ler_config_de(&arquivo);

        assert_eq!(lida.config, config);
        assert_eq!(lida.aviso, None);
    }

    #[test]
    fn config_ausente_vira_padrao() {
        let raiz = tempfile::tempdir().unwrap();
        let lida = ler_config_de(&raiz.path().join("biblioteca.json"));
        assert_eq!(lida.config, Config::default());
        assert_eq!(lida.config.versao, 1);
        assert_eq!(lida.aviso, None);
    }

    #[test]
    fn config_corrompida_vira_padrao_e_e_guardada_ao_lado() {
        let raiz = tempfile::tempdir().unwrap();
        let arquivo = raiz.path().join("biblioteca.json");
        fs::write(&arquivo, "{lixo").unwrap();

        let lida = ler_config_de(&arquivo);

        assert_eq!(lida.config, Config::default());
        assert!(lida.aviso.is_some());
        assert!(raiz.path().join("biblioteca.corrompida.json").exists());
    }
}
