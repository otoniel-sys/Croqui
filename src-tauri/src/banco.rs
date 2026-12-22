//! `banco.json`: as leituras que a IA fez dos locais do banco, guardadas pelo id do local. Fica
//! na mesma pasta de `biblioteca.json`. O Rust não confere o conteúdo de cada leitura: quem confere
//! é o zod, na interface, ao carregar.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Uma gravação por vez: duas leituras terminando juntas não podem apagar uma à outra.
static GRAVACAO: Mutex<()> = Mutex::new(());

fn um() -> u32 {
    1
}

#[derive(Serialize, Deserialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Banco {
    #[serde(default = "um")]
    pub versao: u32,
    #[serde(default)]
    pub leituras: BTreeMap<String, serde_json::Value>,
}

impl Default for Banco {
    fn default() -> Self {
        Banco { versao: um(), leituras: BTreeMap::new() }
    }
}

/// Sem arquivo, o banco está vazio. Arquivo danificado é guardado ao lado como
/// `banco.corrompido.json` e o banco recomeça vazio. Arquivo que existe mas não abre dá erro:
/// recomeçar vazio faria a próxima gravação apagar as leituras.
pub fn ler_banco_de(arquivo: &Path) -> Result<Banco, String> {
    let bytes = match fs::read(arquivo) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Banco::default()),
        Err(e) => return Err(format!("Não foi possível ler as leituras do banco: {e}")),
    };
    let lido = std::str::from_utf8(&bytes).ok().and_then(|texto| serde_json::from_str(texto).ok());
    Ok(lido.unwrap_or_else(|| {
        let _ = fs::rename(arquivo, arquivo.with_file_name("banco.corrompido.json"));
        Banco::default()
    }))
}

fn gravar(arquivo: &Path, banco: &Banco) -> Result<(), String> {
    let erro = |e: std::io::Error| format!("Não foi possível guardar a leitura do banco: {e}");
    if let Some(pasta) = arquivo.parent() {
        fs::create_dir_all(pasta).map_err(erro)?;
    }
    let texto = serde_json::to_string_pretty(banco).map_err(|e| e.to_string())?;
    let temporario = arquivo.with_extension("json.tmp");
    fs::write(&temporario, texto).map_err(erro)?;
    fs::rename(&temporario, arquivo).map_err(erro)
}

fn alterar(arquivo: &Path, mudanca: impl FnOnce(&mut Banco)) -> Result<(), String> {
    let _vez = GRAVACAO.lock().unwrap_or_else(|envenenado| envenenado.into_inner());
    let mut banco = ler_banco_de(arquivo)?;
    mudanca(&mut banco);
    gravar(arquivo, &banco)
}

/// Lê, insere (ou troca) a leitura e grava por um temporário.
pub fn salvar_leitura_em(arquivo: &Path, id: &str, leitura: serde_json::Value) -> Result<(), String> {
    alterar(arquivo, |banco| {
        banco.leituras.insert(id.to_string(), leitura);
    })
}

pub fn esquecer_leitura_em(arquivo: &Path, id: &str) -> Result<(), String> {
    alterar(arquivo, |banco| {
        banco.leituras.remove(id);
    })
}

/// `criatura-z.png`: categoria em minúsculas, hífen e uma letra ou um número. Nada de caminho.
fn nome_de_generico_valido(nome: &str) -> bool {
    let Some(base) = nome.strip_suffix(".png") else { return false };
    let Some((categoria, inicial)) = base.split_once('-') else { return false };
    let mut letras = inicial.chars();
    let inicial_ok = matches!((letras.next(), letras.next()), (Some(c), None) if c.is_ascii_lowercase() || c.is_ascii_digit());
    !categoria.is_empty() && categoria.chars().all(|c| c.is_ascii_lowercase()) && inicial_ok
}

/// Grava o PNG do token genérico (círculo com a cor da categoria e a inicial), desenhado pela
/// interface. Fica na pasta de dados do app, nunca nas pastas do usuário.
pub fn salvar_token_generico_em(pasta: &Path, nome: &str, png: &[u8]) -> Result<PathBuf, String> {
    if !nome_de_generico_valido(nome) {
        return Err(format!("Nome de token genérico inválido: {nome}"));
    }
    if png.is_empty() {
        return Err("O desenho do token genérico veio vazio.".into());
    }
    let erro = |e: std::io::Error| format!("Não foi possível guardar o token genérico: {e}");
    fs::create_dir_all(pasta).map_err(erro)?;
    let destino = pasta.join(nome);
    fs::write(&destino, png).map_err(erro)?;
    Ok(destino)
}

#[cfg(test)]
mod testes {
    use super::*;
    use serde_json::json;

    #[test]
    fn token_generico_grava_e_devolve_o_caminho() {
        let raiz = tempfile::tempdir().unwrap();
        let pasta = raiz.path().join("tokens-genericos");
        let caminho = salvar_token_generico_em(&pasta, "criatura-z.png", b"png1").unwrap();
        assert_eq!(caminho, pasta.join("criatura-z.png"));
        assert_eq!(fs::read(&caminho).unwrap(), b"png1");
        salvar_token_generico_em(&pasta, "criatura-z.png", b"png2").unwrap();
        assert_eq!(fs::read(&caminho).unwrap(), b"png2");
        assert!(salvar_token_generico_em(&pasta, "npc-3.png", b"x").is_ok());
    }

    #[test]
    fn token_generico_recusa_nome_estranho_e_png_vazio() {
        let raiz = tempfile::tempdir().unwrap();
        let pasta = raiz.path().join("tokens-genericos");
        for nome in ["../x.png", "a.png", "criatura-z.exe", "criatura-zz.png", "Criatura-z.png", "criatura-Z.png", "-z.png", "a/b-c.png"] {
            assert!(salvar_token_generico_em(&pasta, nome, b"x").is_err(), "{nome}");
        }
        assert!(salvar_token_generico_em(&pasta, "item-x.png", b"").is_err());
        assert!(!raiz.path().join("x.png").exists());
    }

    #[test]
    fn banco_ausente_e_vazio() {
        let raiz = tempfile::tempdir().unwrap();
        assert_eq!(ler_banco_de(&raiz.path().join("banco.json")).unwrap(), Banco::default());
    }

    #[test]
    fn salvar_e_ler_de_novo_guarda_a_leitura() {
        let raiz = tempfile::tempdir().unwrap();
        let arquivo = raiz.path().join("config").join("banco.json");
        salvar_leitura_em(&arquivo, "Igreja", json!({ "descricao": "Uma igreja." })).unwrap();
        let banco = ler_banco_de(&arquivo).unwrap();
        assert_eq!(banco.versao, 1);
        assert_eq!(banco.leituras["Igreja"], json!({ "descricao": "Uma igreja." }));
        assert!(!arquivo.with_extension("json.tmp").exists());
    }

    #[test]
    fn salvar_outra_leitura_mantem_a_primeira() {
        let raiz = tempfile::tempdir().unwrap();
        let arquivo = raiz.path().join("banco.json");
        salvar_leitura_em(&arquivo, "Igreja", json!(1)).unwrap();
        salvar_leitura_em(&arquivo, "Cabana|2A", json!(2)).unwrap();
        salvar_leitura_em(&arquivo, "Igreja", json!(3)).unwrap();
        let banco = ler_banco_de(&arquivo).unwrap();
        assert_eq!(banco.leituras.len(), 2);
        assert_eq!(banco.leituras["Igreja"], json!(3));
        assert_eq!(banco.leituras["Cabana|2A"], json!(2));
    }

    #[test]
    fn banco_corrompido_e_guardado_ao_lado_e_volta_vazio() {
        let raiz = tempfile::tempdir().unwrap();
        let arquivo = raiz.path().join("banco.json");
        fs::write(&arquivo, "{ quebrado").unwrap();
        assert_eq!(ler_banco_de(&arquivo).unwrap(), Banco::default());
        assert_eq!(fs::read_to_string(raiz.path().join("banco.corrompido.json")).unwrap(), "{ quebrado");
    }

    #[test]
    fn banco_que_nao_abre_da_erro() {
        let raiz = tempfile::tempdir().unwrap();
        let arquivo = raiz.path().join("banco.json");
        fs::create_dir(&arquivo).unwrap();
        assert!(ler_banco_de(&arquivo).is_err());
        assert!(salvar_leitura_em(&arquivo, "Igreja", json!(1)).is_err());
        assert!(arquivo.is_dir());
    }

    #[test]
    fn esquecer_tira_so_aquela_leitura() {
        let raiz = tempfile::tempdir().unwrap();
        let arquivo = raiz.path().join("banco.json");
        salvar_leitura_em(&arquivo, "Igreja", json!(1)).unwrap();
        salvar_leitura_em(&arquivo, "Cabana", json!(2)).unwrap();
        esquecer_leitura_em(&arquivo, "Igreja").unwrap();
        let banco = ler_banco_de(&arquivo).unwrap();
        assert_eq!(banco.leituras.keys().collect::<Vec<_>>(), vec!["Cabana"]);
    }
}
