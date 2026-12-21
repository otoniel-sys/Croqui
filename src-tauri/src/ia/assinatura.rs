//! A ponte com os programas oficiais: acha, roda e lê o Claude Code e o Antigravity, para usar o
//! plano do usuário no lugar da chave de API.

use super::programa::{self, Chamada, Falha, Saida};
use super::{ErroIa, JanelaCota, PedidoIa, Provedor, RespostaIa, Situacao, TipoErroIa, antigravity, claude_code};
use base64::Engine;
use std::path::{Path, PathBuf};
use std::time::Duration;

const TEMPO: Duration = Duration::from_secs(180);
/// O modelo que pensa mais levou 392 s no teste.
const TEMPO_DO_MAIS_LENTO: Duration = Duration::from_secs(480);
const FIM_DO_MAIS_LENTO: &str = "-xhigh";
/// Login e cota: perguntas ao próprio programa, sem gastar tokens.
const TEMPO_DA_PERGUNTA: Duration = Duration::from_secs(20);

fn nome_do_programa(provedor: Provedor) -> &'static str {
    match provedor {
        Provedor::Gemini => "Antigravity",
        _ => "Claude Code",
    }
}

fn achar_programa(provedor: Provedor) -> Option<PathBuf> {
    let (arquivo, variavel, resto) = match provedor {
        Provedor::Claude => ("claude.exe", "USERPROFILE", ".local/bin"),
        Provedor::Gemini => ("agy.exe", "LOCALAPPDATA", "agy/bin"),
        Provedor::Openai => return None,
    };
    let conhecido = std::env::var_os(variavel).map(|base| Path::new(&base).join(resto).join(arquivo));
    programa::achar(arquivo, conhecido.as_slice(), std::env::var_os("PATH").as_deref())
}

fn tempo_de(modelo: &str) -> Duration {
    if modelo.ends_with(FIM_DO_MAIS_LENTO) { TEMPO_DO_MAIS_LENTO } else { TEMPO }
}

fn nao_encontrado(provedor: Provedor) -> ErroIa {
    let mensagem = format!("O {} não foi encontrado neste computador.", nome_do_programa(provedor));
    ErroIa::novo(TipoErroIa::Chave, mensagem)
}

fn erro_da_falha(falha: Falha, provedor: Provedor) -> ErroIa {
    match (falha, provedor) {
        (Falha::NaoAbriu, _) => nao_encontrado(provedor),
        (Falha::Tempo, Provedor::Gemini) => ErroIa::novo(TipoErroIa::Rede, antigravity::DEMOROU),
        (Falha::Tempo, _) => ErroIa::novo(
            TipoErroIa::Rede,
            format!("O {} demorou demais para responder. Tente de novo ou escolha um modelo mais leve.", provedor.nome()),
        ),
    }
}

/// O Antigravity às vezes não termina: tenta mais uma vez, e só uma.
fn repetir_se_tempo<T>(mut tentar: impl FnMut() -> Result<T, ErroIa>) -> Result<T, ErroIa> {
    match tentar() {
        Err(erro) if erro.tipo == TipoErroIa::Rede => tentar(),
        resultado => resultado,
    }
}

fn recusar_sem_programa(provedor: Provedor) -> Result<PathBuf, ErroIa> {
    if provedor == Provedor::Openai {
        return Err(ErroIa::novo(TipoErroIa::Outro, "O GPT ainda não funciona pela assinatura."));
    }
    achar_programa(provedor).ok_or_else(|| nao_encontrado(provedor))
}

/// Manda o pedido ao programa oficial e espera a resposta. Demora: chamar fora da thread da janela.
pub fn pedir(pedido: &PedidoIa, jpeg: Option<&[u8]>) -> Result<RespostaIa, ErroIa> {
    let provedor = pedido.provedor;
    let exe = recusar_sem_programa(provedor)?;
    let tempo = tempo_de(&pedido.modelo);
    if provedor == Provedor::Claude {
        let imagem = jpeg.map(|jpeg| base64::engine::general_purpose::STANDARD.encode(jpeg));
        let saida = programa::rodar(Chamada {
            exe,
            args: claude_code::argumentos(pedido),
            entrada: Some(claude_code::entrada(pedido, imagem.as_deref())),
            pasta: std::env::temp_dir(),
            tempo,
            ambiente: ambiente_do_claude(),
        })
        .map_err(|falha| erro_da_falha(falha, provedor))?;
        return claude_code::ler(&saida.stdout);
    }

    let discos = antigravity::outros_discos();
    let tentar = || {
        let pasta = antigravity::PastaDeTrabalho::criar(&antigravity::base_de_trabalho(), jpeg, &pedido.esquema)?;
        let saida = programa::rodar(Chamada {
            exe: exe.clone(),
            args: antigravity::argumentos(pedido, pasta.caminho(), &discos, tempo),
            entrada: None,
            pasta: pasta.caminho().to_path_buf(),
            tempo,
            ambiente: Vec::new(),
        })
        .map_err(|falha| erro_da_falha(falha, provedor))?;
        antigravity::ler(&saida)
    };
    if tempo == TEMPO_DO_MAIS_LENTO { tentar() } else { repetir_se_tempo(tentar) }
}

fn ambiente_do_claude() -> Vec<(String, String)> {
    claude_code::AMBIENTE.iter().map(|(nome, valor)| (nome.to_string(), valor.to_string())).collect()
}

fn perguntar(exe: PathBuf, args: Vec<String>) -> Result<Saida, Falha> {
    let (pasta, tempo) = (std::env::temp_dir(), TEMPO_DA_PERGUNTA);
    programa::rodar(Chamada { exe, args, entrada: None, pasta, tempo, ambiente: Vec::new() })
}

fn textos(args: &[&str]) -> Vec<String> {
    args.iter().map(|arg| arg.to_string()).collect()
}

/// Se o programa existe e com que tipo de conta está logado. Não gasta tokens.
pub fn situacao(provedor: Provedor) -> Situacao {
    let Some(exe) = achar_programa(provedor) else { return Situacao::NaoEncontrado };
    let args = match provedor {
        Provedor::Gemini => textos(&["login", "--status"]),
        _ => textos(&["auth", "status"]),
    };
    match perguntar(exe, args) {
        Err(Falha::NaoAbriu) => Situacao::NaoEncontrado,
        Err(Falha::Tempo) => Situacao::Desconhecido,
        Ok(saida) if provedor == Provedor::Gemini => antigravity::ler_situacao(&saida),
        Ok(saida) => claude_code::ler_situacao(&saida.stdout),
    }
}

/// Quanto da cota do plano já foi usado; `None` se o programa não disser. Não gasta tokens.
pub fn cota(provedor: Provedor, modelo: &str) -> Option<Vec<JanelaCota>> {
    let exe = achar_programa(provedor)?;
    if provedor == Provedor::Gemini {
        let saida = perguntar(exe, textos(&["usage", "--json"])).ok()?;
        return antigravity::ler_cota(&saida.stdout, modelo);
    }
    let saida = perguntar(exe, claude_code::argumentos_da_cota()).ok()?;
    claude_code::ler_cota(&saida.stdout)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn contar(erro: TipoErroIa) -> u32 {
        let mut vezes = 0;
        let resultado: Result<(), _> = repetir_se_tempo(|| {
            vezes += 1;
            Err(ErroIa::novo(erro, "x"))
        });
        assert_eq!(resultado.unwrap_err().tipo, erro);
        vezes
    }

    #[test]
    fn repete_uma_vez_so_quando_demorou() {
        assert_eq!(contar(TipoErroIa::Rede), 2);
        assert_eq!(contar(TipoErroIa::Limite), 1);
        assert_eq!(contar(TipoErroIa::Chave), 1);
        let mut vezes = 0;
        let resultado = repetir_se_tempo(|| {
            vezes += 1;
            if vezes == 1 { Err(ErroIa::novo(TipoErroIa::Rede, "x")) } else { Ok(vezes) }
        });
        assert_eq!(resultado, Ok(2));
    }

    #[test]
    fn o_modelo_que_pensa_mais_tem_mais_tempo() {
        assert_eq!(tempo_de("gemini-4-neon-xhigh").as_secs(), 480);
        assert_eq!(tempo_de("opus").as_secs(), 180);
    }

    #[test]
    fn falhas_viram_mensagem_para_o_usuario() {
        let erro = |falha, provedor| {
            let erro = erro_da_falha(falha, provedor);
            (erro.tipo, erro.mensagem)
        };
        let sem_claude = "O Claude Code não foi encontrado neste computador.".to_string();
        assert_eq!(erro(Falha::NaoAbriu, Provedor::Claude), (TipoErroIa::Chave, sem_claude));
        let sem_agy = "O Antigravity não foi encontrado neste computador.".to_string();
        assert_eq!(erro(Falha::NaoAbriu, Provedor::Gemini), (TipoErroIa::Chave, sem_agy));
        assert_eq!(erro(Falha::Tempo, Provedor::Gemini), (TipoErroIa::Rede, antigravity::DEMOROU.to_string()));
        assert_eq!(erro(Falha::Tempo, Provedor::Claude).0, TipoErroIa::Rede);
    }

    #[test]
    fn gpt_nao_tem_assinatura() {
        let erro = recusar_sem_programa(Provedor::Openai).unwrap_err();
        assert_eq!((erro.tipo, erro.mensagem.as_str()), (TipoErroIa::Outro, "O GPT ainda não funciona pela assinatura."));
        assert_eq!(situacao(Provedor::Openai), Situacao::NaoEncontrado);
        assert_eq!(cota(Provedor::Openai, "gpt"), None);
    }
}
