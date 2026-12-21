//! Roda um programa oficial (Claude Code, Antigravity) sem janela, com entrada, tempo limite e um
//! ambiente sem chaves de API, para que ele use o login da assinatura e não cobre da conta da API.

use std::ffi::{OsStr, OsString};
use std::io::{Read, Write};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::mpsc::{self, Receiver};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub struct Chamada {
    pub exe: PathBuf,
    pub args: Vec<String>,
    pub entrada: Option<Vec<u8>>,
    pub pasta: PathBuf,
    pub tempo: Duration,
    /// Variáveis a mais, por cima do ambiente limpo.
    pub ambiente: Vec<(String, String)>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Saida {
    pub codigo: Option<i32>,
    pub stdout: String,
    pub stderr: String,
}

#[derive(Debug, PartialEq)]
pub enum Falha {
    NaoAbriu,
    /// Passou do tempo; o programa e os filhos dele foram encerrados.
    Tempo,
}

/// Começos de nome que o programa não recebe: chaves de API e ajustes de outra sessão.
const PREFIXOS_PROIBIDOS: [&str; 5] = ["ANTHROPIC", "CLAUDE", "GEMINI", "GOOGLE", "OPENAI"];
/// Diz onde está o login do Claude Code.
const EXCECAO: &str = "CLAUDE_CONFIG_DIR";
/// Não abre uma janela preta de terminal.
const SEM_JANELA: u32 = 0x0800_0000;
const ENTRE_CONFERIDAS: Duration = Duration::from_millis(50);
/// Quanto esperar o resto da saída depois que o programa fecha: um processo filho pode ficar com ela aberta.
const ESPERA_DA_SAIDA: Duration = Duration::from_secs(2);

pub fn ambiente_limpo(vars: impl Iterator<Item = (OsString, OsString)>) -> Vec<(OsString, OsString)> {
    vars.filter(|(nome, _)| {
        let nome = nome.to_string_lossy().to_ascii_uppercase();
        nome == EXCECAO || !PREFIXOS_PROIBIDOS.iter().any(|prefixo| nome.starts_with(prefixo))
    })
    .collect()
}

/// Procura nos lugares conhecidos (caminhos completos) e depois em cada pasta do PATH.
pub fn achar(arquivo: &str, lugares: &[PathBuf], path: Option<&OsStr>) -> Option<PathBuf> {
    let do_path: Vec<PathBuf> = path.map(|p| std::env::split_paths(p).map(|pasta| pasta.join(arquivo)).collect()).unwrap_or_default();
    lugares.iter().cloned().chain(do_path).find(|caminho| caminho.is_file())
}

/// Lê um canal numa thread própria: com a entrada e as duas saídas numa thread só, um canal cheio travaria tudo.
fn ler_canal(mut canal: impl Read + Send + 'static) -> (Arc<Mutex<Vec<u8>>>, Receiver<()>) {
    let lido = Arc::new(Mutex::new(Vec::new()));
    let destino = Arc::clone(&lido);
    let (avisar, acabou) = mpsc::channel();
    std::thread::spawn(move || {
        let mut pedaco = [0u8; 8192];
        while let Ok(n) = canal.read(&mut pedaco) {
            if n == 0 {
                break;
            }
            destino.lock().unwrap_or_else(|e| e.into_inner()).extend_from_slice(&pedaco[..n]);
        }
        let _ = avisar.send(());
    });
    (lido, acabou)
}

fn texto_lido((lido, acabou): (Arc<Mutex<Vec<u8>>>, Receiver<()>)) -> String {
    let _ = acabou.recv_timeout(ESPERA_DA_SAIDA);
    String::from_utf8_lossy(&lido.lock().unwrap_or_else(|e| e.into_inner())).into_owned()
}

fn encerrar(filho: &mut Child) {
    let taskkill = Path::new(&std::env::var_os("SystemRoot").unwrap_or("C:\\Windows".into())).join("System32\\taskkill.exe");
    let _ = Command::new(taskkill)
        .args(["/PID", &filho.id().to_string(), "/T", "/F"])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .creation_flags(SEM_JANELA)
        .status();
    let _ = filho.kill();
    let _ = filho.wait();
}

/// Roda o programa até o fim ou até o tempo limite. Bloqueia: chamar fora da thread principal.
pub fn rodar(chamada: Chamada) -> Result<Saida, Falha> {
    let mut filho = Command::new(&chamada.exe)
        .args(&chamada.args)
        .current_dir(&chamada.pasta)
        .env_clear()
        .envs(ambiente_limpo(std::env::vars_os()))
        .envs(chamada.ambiente)
        .stdin(if chamada.entrada.is_some() { Stdio::piped() } else { Stdio::null() })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .creation_flags(SEM_JANELA)
        .spawn()
        .map_err(|_| Falha::NaoAbriu)?;

    let stdout = filho.stdout.take().map(ler_canal);
    let stderr = filho.stderr.take().map(ler_canal);
    if let (Some(mut canal), Some(entrada)) = (filho.stdin.take(), chamada.entrada) {
        // Se o programa fecha antes de ler tudo, a escrita falha e o motivo está na saída dele.
        std::thread::spawn(move || canal.write_all(&entrada));
    }

    let inicio = Instant::now();
    let codigo = loop {
        match filho.try_wait() {
            Ok(Some(status)) => break status.code(),
            Ok(None) if inicio.elapsed() < chamada.tempo => std::thread::sleep(ENTRE_CONFERIDAS),
            _ => {
                encerrar(&mut filho);
                return Err(Falha::Tempo);
            }
        }
    };
    Ok(Saida {
        codigo,
        stdout: stdout.map(texto_lido).unwrap_or_default(),
        stderr: stderr.map(texto_lido).unwrap_or_default(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cmd(args: &[&str], entrada: Option<Vec<u8>>, segundos: u64) -> Chamada {
        Chamada {
            exe: PathBuf::from(r"C:\Windows\System32\cmd.exe"),
            args: args.iter().map(|a| a.to_string()).collect(),
            entrada,
            pasta: std::env::temp_dir(),
            tempo: Duration::from_secs(segundos),
            ambiente: Vec::new(),
        }
    }

    #[test]
    fn devolve_saida_e_codigo() {
        let saida = rodar(cmd(&["/c", "echo oi& exit 3"], None, 10)).unwrap();
        assert_eq!((saida.stdout.trim(), saida.codigo), ("oi", Some(3)));
    }

    #[test]
    fn ambiente_a_mais_chega_ao_programa() {
        let mut chamada = cmd(&["/c", "echo %CROQUI_TESTE%"], None, 10);
        chamada.ambiente = vec![("CROQUI_TESTE".into(), "chegou".into())];
        assert_eq!(rodar(chamada).unwrap().stdout.trim(), "chegou");
    }

    #[test]
    fn entrada_e_saida_grandes_nao_travam() {
        let linha = "x".repeat(100) + "\r\n";
        let saida = rodar(cmd(&["/c", "sort"], Some(linha.repeat(20_000).into_bytes()), 30)).unwrap();
        assert_eq!(saida.stdout.lines().count(), 20_000);
    }

    #[test]
    fn tempo_encerra_o_programa_e_os_filhos() {
        let inicio = Instant::now();
        assert_eq!(rodar(cmd(&["/c", "ping -n 30 127.0.0.1"], None, 1)).unwrap_err(), Falha::Tempo);
        assert!(inicio.elapsed() < Duration::from_secs(8));
    }

    #[test]
    fn filho_que_fica_com_a_saida_aberta_nao_prende_a_chamada() {
        let inicio = Instant::now();
        let saida = rodar(cmd(&["/c", "echo oi& start /b ping -n 12 127.0.0.1"], None, 30)).unwrap();
        assert!(saida.stdout.starts_with("oi"));
        assert!(inicio.elapsed() < Duration::from_secs(8));
    }

    #[test]
    fn programa_inexistente_da_nao_abriu() {
        let mut chamada = cmd(&[], None, 1);
        chamada.exe = std::env::temp_dir().join("croqui-nada.exe");
        assert_eq!(rodar(chamada).unwrap_err(), Falha::NaoAbriu);
    }

    #[test]
    fn ambiente_tira_chaves_e_mantem_o_login() {
        let nomes = [
            "ANTHROPIC_API_KEY",
            "claude_code_x",
            "GEMINI_API_KEY",
            "GOOGLE_API_KEY",
            "OPENAI_API_KEY",
            "CLAUDE_CONFIG_DIR",
            "PATH",
        ];
        let limpo = ambiente_limpo(nomes.iter().map(|n| (n.into(), "v".into())));
        let ficaram: Vec<_> = limpo.iter().map(|(n, _)| n.to_str().unwrap()).collect();
        assert_eq!(ficaram, ["CLAUDE_CONFIG_DIR", "PATH"]);
    }

    #[test]
    fn achar_prefere_os_lugares_conhecidos_e_depois_o_path() {
        let raiz = tempfile::tempdir().unwrap();
        let (a, b) = (raiz.path().join("a"), raiz.path().join("b"));
        for pasta in [&a, &b] {
            std::fs::create_dir(pasta).unwrap();
            std::fs::write(pasta.join("x.exe"), "").unwrap();
        }
        let lugares = [a.join("x.exe")];
        assert_eq!(achar("x.exe", &lugares, Some(b.as_os_str())), Some(a.join("x.exe")));
        std::fs::remove_file(a.join("x.exe")).unwrap();
        assert_eq!(achar("x.exe", &lugares, Some(b.as_os_str())), Some(b.join("x.exe")));
        std::fs::rename(b.join("x.exe"), b.join("x.cmd")).unwrap();
        assert_eq!(achar("x.exe", &lugares, Some(b.as_os_str())), None);
        assert_eq!(achar("x.exe", &[], None), None);
    }
}
