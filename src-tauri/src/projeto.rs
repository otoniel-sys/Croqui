//! Projeto: ler e salvar o `.mapa.json`, com as imagens copiadas para `Nome_arquivos/`.
//! O mapa é tratado como JSON genérico: só `imagens.*.arquivo` muda. A interface valida o resto.

use crate::biblioteca::{com_barras, fnv1a};
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

const EXTENSAO_MAPA: &str = ".mapa.json";

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Salvo {
    /// Imagens que não existem mais no disco (caminho como estava no mapa).
    pub faltando: Vec<String>,
    /// Para cada imagem gravada: caminho no mapa → cópia na pasta do mapa (completo, com `/`).
    /// A interface devolve isto no salvamento seguinte, para achar a cópia se a origem sumir.
    pub copias: HashMap<String, String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjetoLido {
    /// O mapa com os caminhos das imagens completos, sempre com `/`.
    pub mapa: Value,
    /// Imagens que não foram encontradas, com o caminho completo.
    pub faltando: Vec<String>,
}

/// `X/Mansao.mapa.json` → `X/Mansao_arquivos`. Sem `.mapa.json`, tira só a extensão.
pub fn pasta_de_arquivos(caminho_mapa: &Path) -> PathBuf {
    let nome = caminho_mapa.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let corte = nome.len().saturating_sub(EXTENSAO_MAPA.len());
    let base = match nome.get(corte..) {
        Some(fim) if fim.eq_ignore_ascii_case(EXTENSAO_MAPA) => nome[..corte].to_owned(),
        _ => Path::new(&nome).file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or(nome.clone()),
    };
    caminho_mapa.with_file_name(format!("{base}_arquivos"))
}

/// Nome do arquivo (sem a pasta), para gravar no mapa.
fn nome_do_arquivo(caminho: &Path) -> String {
    caminho.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()
}

/// Grava ao lado e troca: uma falha no meio não deixa um arquivo cortado com o nome final.
fn gravar_com_seguranca(destino: &Path, conteudo: &[u8]) -> std::io::Result<()> {
    let mut temporario = destino.as_os_str().to_owned();
    temporario.push(".tmp");
    let temporario = PathBuf::from(temporario);
    fs::write(&temporario, conteudo)?;
    fs::rename(&temporario, destino)
}

/// Copia a imagem para a pasta do mapa como `nome-<8 hex do conteúdo>.ext` e devolve o nome.
/// Uma cópia com o mesmo nome já existe quando o conteúdo é o mesmo: não copia de novo.
fn copiar_imagem(origem: &Path, pasta: &Path) -> std::io::Result<String> {
    let bytes = fs::read(origem)?;
    let hash = format!("{:016x}", fnv1a(&bytes));
    let base = origem.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    // Uma cópia já tem o hash no nome (`barril-3f2a9c1d`): Salvar como não repete.
    let sufixo = format!("-{}", &hash[..8]);
    let base = base.strip_suffix(&sufixo).unwrap_or(&base).to_owned();
    let nome = match origem.extension() {
        Some(ext) => format!("{base}-{}.{}", &hash[..8], ext.to_string_lossy().to_lowercase()),
        None => format!("{base}-{}", &hash[..8]),
    };
    let destino = pasta.join(&nome);
    if !destino.is_file() {
        fs::create_dir_all(pasta)?;
        gravar_com_seguranca(&destino, &bytes)?;
    }
    Ok(nome)
}

/// Copia as imagens para `Nome_arquivos/`, troca os caminhos por relativos e grava o mapa.
/// Se a origem sumiu, usa a cópia de um salvamento anterior (`copias`). Sem origem nem cópia,
/// a imagem é gravada como `Nome_arquivos/<nome>` e volta em `faltando`.
/// Salvar não apaga imagens antigas da pasta.
pub fn salvar_projeto_em(
    caminho: &Path,
    mut mapa: Value,
    copias: &HashMap<String, String>,
) -> Result<Salvo, String> {
    let erro = |e: std::io::Error| format!("Não foi possível salvar o mapa: {e}");
    let pasta_arquivos = pasta_de_arquivos(caminho);
    let prefixo = nome_do_arquivo(&pasta_arquivos);
    let mut faltando = Vec::new();
    let mut novas_copias = HashMap::new();

    if let Some(imagens) = mapa.get_mut("imagens").and_then(Value::as_object_mut) {
        for imagem in imagens.values_mut() {
            let Some(arquivo) = imagem.get("arquivo").and_then(Value::as_str) else { continue };
            let origem = PathBuf::from(arquivo);
            let fonte = if origem.is_file() {
                Some(origem.clone())
            } else {
                copias.get(arquivo).map(PathBuf::from).filter(|copia| copia.is_file())
            };
            let nome = match &fonte {
                None => {
                    faltando.push(arquivo.to_owned());
                    nome_do_arquivo(&origem)
                }
                Some(fonte) if fonte.parent() == Some(pasta_arquivos.as_path()) => nome_do_arquivo(fonte),
                Some(fonte) => copiar_imagem(fonte, &pasta_arquivos).map_err(|e| {
                    format!("Não foi possível copiar a imagem {}: {e}", com_barras(fonte))
                })?,
            };
            if fonte.is_some() {
                novas_copias.insert(arquivo.to_owned(), com_barras(&pasta_arquivos.join(&nome)));
            }
            imagem["arquivo"] = Value::String(format!("{prefixo}/{nome}"));
        }
    }

    if let Some(pasta) = caminho.parent() {
        fs::create_dir_all(pasta).map_err(erro)?;
    }
    let texto = serde_json::to_string_pretty(&mapa).map_err(|e| e.to_string())?;
    gravar_com_seguranca(caminho, texto.as_bytes()).map_err(erro)?;
    Ok(Salvo { faltando, copias: novas_copias })
}

/// Caminho relativo que não sai da pasta do mapa: sem disco, sem barra no começo e sem `..`.
fn relativo_seguro(caminho: &str) -> bool {
    !caminho.is_empty()
        && !caminho.starts_with(['/', '\\'])
        && !caminho.contains(':')
        && !caminho.split(['/', '\\']).any(|parte| parte == "..")
}

/// Lê o mapa e completa os caminhos das imagens a partir da pasta dele.
/// Caminho absoluto ou com `..` recusa o arquivo inteiro; imagem que falta volta em `faltando`.
pub fn ler_projeto_de(caminho: &Path) -> Result<ProjetoLido, String> {
    let nome = com_barras(caminho);
    let nao_e_mapa = || format!("Este arquivo não é um mapa do Croqui: {nome}");
    let texto = match fs::read_to_string(caminho) {
        Ok(texto) => texto,
        Err(e) if e.kind() == ErrorKind::NotFound => return Err(format!("Arquivo não encontrado: {nome}")),
        Err(e) if e.kind() == ErrorKind::InvalidData => return Err(nao_e_mapa()),
        Err(e) => return Err(format!("Não foi possível ler {nome}: {e}")),
    };
    let mut mapa: Value = serde_json::from_str(&texto).map_err(|_| nao_e_mapa())?;
    if !mapa.is_object() {
        return Err(nao_e_mapa());
    }

    let pasta = caminho.parent().unwrap_or(Path::new(""));
    let mut faltando = Vec::new();
    if let Some(imagens) = mapa.get_mut("imagens").and_then(Value::as_object_mut) {
        for imagem in imagens.values_mut() {
            let Some(relativo) = imagem.get("arquivo").and_then(Value::as_str) else { continue };
            if !relativo_seguro(relativo) {
                return Err(format!("O mapa aponta para uma imagem fora da pasta do mapa: {relativo}"));
            }
            let completo = pasta.join(relativo);
            let texto = com_barras(&completo);
            if !completo.is_file() {
                faltando.push(texto.clone());
            }
            imagem["arquivo"] = Value::String(texto);
        }
    }
    Ok(ProjetoLido { mapa, faltando })
}

/// Imagens do mapa lido que existem no disco, para liberar na tela.
pub fn imagens_encontradas(lido: &ProjetoLido) -> Vec<String> {
    let Some(imagens) = lido.mapa.get("imagens").and_then(Value::as_object) else { return Vec::new() };
    imagens
        .values()
        .filter_map(|imagem| imagem.get("arquivo").and_then(Value::as_str))
        .filter(|arquivo| !lido.faltando.iter().any(|f| f == arquivo))
        .map(str::to_owned)
        .collect()
}

#[cfg(test)]
mod testes {
    use super::*;
    use image::RgbaImage;
    use serde_json::{Value, json};
    use std::fs;
    use std::collections::HashMap;
    use std::path::Path;

    fn criar_png(caminho: &Path, cor: u8) {
        fs::create_dir_all(caminho.parent().unwrap()).unwrap();
        RgbaImage::from_pixel(4, 4, image::Rgba([cor, 0, 0, 255])).save(caminho).unwrap();
    }

    fn barras(caminho: &Path) -> String {
        caminho.to_string_lossy().replace('\\', "/")
    }

    fn mapa_com(arquivo: &str) -> Value {
        json!({
            "versao": 1,
            "nome": "Mansão",
            "imagens": { "i1": { "id": "i1", "arquivo": arquivo, "larguraPx": 4, "alturaPx": 4 } },
            "props": [{ "id": "p1", "imagemId": "i1", "x": 1.5 }]
        })
    }

    fn arquivo_da_imagem(mapa: &Value) -> &str {
        mapa["imagens"]["i1"]["arquivo"].as_str().unwrap()
    }

    #[test]
    fn pasta_de_arquivos_tira_a_extensao_dupla() {
        assert_eq!(pasta_de_arquivos(Path::new("X/Mansao.mapa.json")), Path::new("X/Mansao_arquivos"));
        assert_eq!(pasta_de_arquivos(Path::new("X/Velho.json")), Path::new("X/Velho_arquivos"));
        assert_eq!(pasta_de_arquivos(Path::new("X/Casa.MAPA.JSON")), Path::new("X/Casa_arquivos"));
    }

    #[test]
    fn salvar_copia_imagens_e_grava_caminho_relativo() {
        let raiz = tempfile::tempdir().unwrap();
        let origem = raiz.path().join("origem").join("barril.png");
        criar_png(&origem, 10);
        let caminho = raiz.path().join("mapas").join("Mansao.mapa.json");
        fs::create_dir_all(caminho.parent().unwrap()).unwrap();

        let salvo = salvar_projeto_em(&caminho, mapa_com(&barras(&origem)), &HashMap::new()).unwrap();

        assert!(salvo.faltando.is_empty());
        let gravado: Value = serde_json::from_str(&fs::read_to_string(&caminho).unwrap()).unwrap();
        let relativo = arquivo_da_imagem(&gravado);
        assert!(relativo.starts_with("Mansao_arquivos/barril-"), "{relativo}");
        assert!(relativo.ends_with(".png"));
        // 8 dígitos hexadecimais entre "barril-" e ".png".
        assert_eq!(relativo.len(), "Mansao_arquivos/barril-".len() + 8 + ".png".len());
        assert!(caminho.parent().unwrap().join(relativo).is_file());
        assert_eq!(gravado["props"][0]["x"], json!(1.5));
    }

    #[test]
    fn salvar_duas_vezes_nao_duplica_copias() {
        let raiz = tempfile::tempdir().unwrap();
        let origem = raiz.path().join("barril.png");
        criar_png(&origem, 10);
        let caminho = raiz.path().join("Mansao.mapa.json");

        salvar_projeto_em(&caminho, mapa_com(&barras(&origem)), &HashMap::new()).unwrap();
        salvar_projeto_em(&caminho, mapa_com(&barras(&origem)), &HashMap::new()).unwrap();

        assert_eq!(fs::read_dir(raiz.path().join("Mansao_arquivos")).unwrap().count(), 1);
    }

    #[test]
    fn salvar_imagem_que_ja_esta_na_pasta_do_mapa_nao_copia_de_novo() {
        let raiz = tempfile::tempdir().unwrap();
        let ja_copiada = raiz.path().join("Mansao_arquivos").join("mesa-00000000.png");
        criar_png(&ja_copiada, 20);
        let caminho = raiz.path().join("Mansao.mapa.json");

        salvar_projeto_em(&caminho, mapa_com(&barras(&ja_copiada)), &HashMap::new()).unwrap();

        let gravado: Value = serde_json::from_str(&fs::read_to_string(&caminho).unwrap()).unwrap();
        assert_eq!(arquivo_da_imagem(&gravado), "Mansao_arquivos/mesa-00000000.png");
        assert_eq!(fs::read_dir(raiz.path().join("Mansao_arquivos")).unwrap().count(), 1);
    }

    #[test]
    fn salvar_nao_deixa_tmp() {
        let raiz = tempfile::tempdir().unwrap();
        let origem = raiz.path().join("barril.png");
        criar_png(&origem, 10);
        let caminho = raiz.path().join("Mansao.mapa.json");

        salvar_projeto_em(&caminho, mapa_com(&barras(&origem)), &HashMap::new()).unwrap();

        let tem_tmp = |pasta: &Path| {
            fs::read_dir(pasta).unwrap().flatten().any(|e| e.file_name().to_string_lossy().ends_with(".tmp"))
        };
        assert!(!tem_tmp(raiz.path()));
        assert!(!tem_tmp(&raiz.path().join("Mansao_arquivos")));
    }

    #[test]
    fn salvar_com_imagem_que_sumiu_lista_em_faltando() {
        let raiz = tempfile::tempdir().unwrap();
        let sumida = barras(&raiz.path().join("sumiu.png"));
        let caminho = raiz.path().join("Mansao.mapa.json");

        let salvo = salvar_projeto_em(&caminho, mapa_com(&sumida), &HashMap::new()).unwrap();

        assert_eq!(salvo.faltando, vec![sumida]);
        let gravado: Value = serde_json::from_str(&fs::read_to_string(&caminho).unwrap()).unwrap();
        assert_eq!(arquivo_da_imagem(&gravado), "Mansao_arquivos/sumiu.png");
    }

    #[test]
    fn salvar_mover_a_pasta_e_abrir_devolve_o_mesmo_mapa() {
        let raiz = tempfile::tempdir().unwrap();
        let origem = raiz.path().join("biblioteca").join("barril.png");
        criar_png(&origem, 10);
        let pasta_a = raiz.path().join("a");
        fs::create_dir_all(&pasta_a).unwrap();
        let mapa = mapa_com(&barras(&origem));
        salvar_projeto_em(&pasta_a.join("Mansao.mapa.json"), mapa.clone(), &HashMap::new()).unwrap();

        let pasta_b = raiz.path().join("b");
        fs::rename(&pasta_a, &pasta_b).unwrap();
        fs::remove_dir_all(raiz.path().join("biblioteca")).unwrap();
        let lido = ler_projeto_de(&pasta_b.join("Mansao.mapa.json")).unwrap();

        assert!(lido.faltando.is_empty());
        let arquivo = arquivo_da_imagem(&lido.mapa).to_owned();
        assert!(arquivo.starts_with(&format!("{}/Mansao_arquivos/barril-", barras(&pasta_b))), "{arquivo}");
        assert!(Path::new(&arquivo).is_file());
        let mut esperado = mapa;
        esperado["imagens"]["i1"]["arquivo"] = json!(arquivo);
        assert_eq!(lido.mapa, esperado);
    }

    #[test]
    fn salvar_de_novo_sem_a_origem_usa_a_copia_ja_feita() {
        let raiz = tempfile::tempdir().unwrap();
        let origem = raiz.path().join("patreon").join("zumbi.png");
        criar_png(&origem, 30);
        let caminho = raiz.path().join("Mansao.mapa.json");
        let primeiro = salvar_projeto_em(&caminho, mapa_com(&barras(&origem)), &HashMap::new()).unwrap();
        let copia = primeiro.copias.get(&barras(&origem)).cloned().expect("a cópia volta em copias");
        assert!(Path::new(&copia).is_file());

        fs::remove_dir_all(raiz.path().join("patreon")).unwrap();
        let segundo = salvar_projeto_em(&caminho, mapa_com(&barras(&origem)), &primeiro.copias).unwrap();

        assert!(segundo.faltando.is_empty());
        let gravado: Value = serde_json::from_str(&fs::read_to_string(&caminho).unwrap()).unwrap();
        let nome_copia = Path::new(&copia).file_name().unwrap().to_string_lossy().into_owned();
        assert_eq!(arquivo_da_imagem(&gravado), format!("Mansao_arquivos/{nome_copia}"));
    }

    #[test]
    fn salvar_como_nao_repete_o_hash_no_nome() {
        let raiz = tempfile::tempdir().unwrap();
        let origem = raiz.path().join("barril.png");
        criar_png(&origem, 10);
        let velho = raiz.path().join("Velho.mapa.json");
        let salvo = salvar_projeto_em(&velho, mapa_com(&barras(&origem)), &HashMap::new()).unwrap();
        let copia = salvo.copias.get(&barras(&origem)).cloned().unwrap();

        let novo = raiz.path().join("Novo.mapa.json");
        salvar_projeto_em(&novo, mapa_com(&copia), &HashMap::new()).unwrap();

        let gravado: Value = serde_json::from_str(&fs::read_to_string(&novo).unwrap()).unwrap();
        let nome_copia = Path::new(&copia).file_name().unwrap().to_string_lossy().into_owned();
        assert_eq!(arquivo_da_imagem(&gravado), format!("Novo_arquivos/{nome_copia}"));
    }

    #[test]
    fn salvar_como_sem_a_origem_copia_a_copia_para_a_pasta_nova() {
        let raiz = tempfile::tempdir().unwrap();
        let origem = raiz.path().join("patreon").join("zumbi.png");
        criar_png(&origem, 30);
        let velho = raiz.path().join("Velho.mapa.json");
        let salvo = salvar_projeto_em(&velho, mapa_com(&barras(&origem)), &HashMap::new()).unwrap();
        fs::remove_dir_all(raiz.path().join("patreon")).unwrap();

        let novo = raiz.path().join("outra").join("Novo.mapa.json");
        let resultado = salvar_projeto_em(&novo, mapa_com(&barras(&origem)), &salvo.copias).unwrap();

        assert!(resultado.faltando.is_empty());
        let gravado: Value = serde_json::from_str(&fs::read_to_string(&novo).unwrap()).unwrap();
        let relativo = arquivo_da_imagem(&gravado).to_owned();
        assert!(relativo.starts_with("Novo_arquivos/zumbi-"), "{relativo}");
        assert!(novo.parent().unwrap().join(&relativo).is_file());
        assert_eq!(resultado.copias.get(&barras(&origem)), Some(&barras(&novo.parent().unwrap().join(&relativo))));
    }

    #[test]
    fn ler_recusa_caminho_absoluto_e_com_ponto_ponto() {
        let raiz = tempfile::tempdir().unwrap();
        let caminho = raiz.path().join("Mansao.mapa.json");
        for ruim in ["C:/x.png", "/x.png", "\\\\servidor\\x.png", "../x.png", "Mansao_arquivos/../../x.png"] {
            fs::write(&caminho, mapa_com(ruim).to_string()).unwrap();
            let erro = ler_projeto_de(&caminho).unwrap_err();
            assert!(erro.contains("fora da pasta do mapa"), "{ruim}: {erro}");
        }
    }

    #[test]
    fn ler_lista_imagens_faltando_e_abre_mesmo_assim() {
        let raiz = tempfile::tempdir().unwrap();
        let caminho = raiz.path().join("Mansao.mapa.json");
        fs::write(&caminho, mapa_com("Mansao_arquivos/sumiu.png").to_string()).unwrap();

        let lido = ler_projeto_de(&caminho).unwrap();

        let esperado = format!("{}/Mansao_arquivos/sumiu.png", barras(raiz.path()));
        assert_eq!(lido.faltando, vec![esperado.clone()]);
        assert_eq!(arquivo_da_imagem(&lido.mapa), esperado);
    }

    #[test]
    fn ler_json_invalido_da_erro_em_portugues() {
        let raiz = tempfile::tempdir().unwrap();
        let caminho = raiz.path().join("Mansao.mapa.json");
        fs::write(&caminho, "{ isto não é json").unwrap();
        assert!(ler_projeto_de(&caminho).unwrap_err().contains("não é um mapa do Croqui"));

        fs::write(&caminho, "[1, 2, 3]").unwrap();
        assert!(ler_projeto_de(&caminho).unwrap_err().contains("não é um mapa do Croqui"));
    }

    #[test]
    fn ler_arquivo_inexistente_da_erro() {
        let raiz = tempfile::tempdir().unwrap();
        let erro = ler_projeto_de(&raiz.path().join("nada.mapa.json")).unwrap_err();
        assert!(erro.contains("não encontrado"), "{erro}");
    }
}
