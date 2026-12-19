//! Cofre das chaves de IA: o Gerenciador de Credenciais do Windows (serviço `Croqui`, usuário =
//! id do provedor). A chave nunca vai para arquivo, log nem mensagem de erro.

use super::Provedor;

const SERVICO: &str = "Croqui";
const ERRO_COFRE: &str = "Não foi possível usar o cofre de senhas do Windows.";

pub trait Cofre: Send + Sync {
    fn guardar(&self, provedor: Provedor, chave: &str) -> Result<(), String>;
    fn ler(&self, provedor: Provedor) -> Result<Option<String>, String>;
    fn apagar(&self, provedor: Provedor) -> Result<(), String>;
}

/// O cofre de verdade. Os erros do keyring viram uma mensagem fixa, sem detalhes.
pub struct CofreWindows;

impl CofreWindows {
    fn entrada(provedor: Provedor) -> Result<keyring::Entry, String> {
        keyring::Entry::new(SERVICO, provedor.id()).map_err(|_| ERRO_COFRE.to_string())
    }
}

impl Cofre for CofreWindows {
    fn guardar(&self, provedor: Provedor, chave: &str) -> Result<(), String> {
        Self::entrada(provedor)?.set_password(chave).map_err(|_| ERRO_COFRE.to_string())
    }

    fn ler(&self, provedor: Provedor) -> Result<Option<String>, String> {
        match Self::entrada(provedor)?.get_password() {
            Ok(chave) => Ok(Some(chave)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err(ERRO_COFRE.to_string()),
        }
    }

    fn apagar(&self, provedor: Provedor) -> Result<(), String> {
        match Self::entrada(provedor)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(_) => Err(ERRO_COFRE.to_string()),
        }
    }
}

/// Cofre na memória, para os testes.
#[cfg(test)]
#[derive(Default)]
pub struct CofreMemoria(std::sync::Mutex<std::collections::HashMap<Provedor, String>>);

#[cfg(test)]
impl Cofre for CofreMemoria {
    fn guardar(&self, provedor: Provedor, chave: &str) -> Result<(), String> {
        self.0.lock().unwrap().insert(provedor, chave.to_string());
        Ok(())
    }
    fn ler(&self, provedor: Provedor) -> Result<Option<String>, String> {
        Ok(self.0.lock().unwrap().get(&provedor).cloned())
    }
    fn apagar(&self, provedor: Provedor) -> Result<(), String> {
        self.0.lock().unwrap().remove(&provedor);
        Ok(())
    }
}

/// Guarda a chave sem os espaços das pontas (comuns ao colar). Chave vazia é recusada.
pub fn guardar_chave_em(cofre: &dyn Cofre, provedor: Provedor, chave: &str) -> Result<(), String> {
    let chave = chave.trim();
    if chave.is_empty() {
        return Err("Cole a chave antes de guardar.".to_string());
    }
    cofre.guardar(provedor, chave)
}

/// Provedores com chave guardada. Um provedor que o cofre não conseguiu ler conta como sem chave.
pub fn chaves_guardadas_em(cofre: &dyn Cofre) -> Vec<Provedor> {
    Provedor::TODOS.into_iter().filter(|p| matches!(cofre.ler(*p), Ok(Some(_)))).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn guardar_ler_e_apagar_na_memoria() {
        let cofre = CofreMemoria::default();
        guardar_chave_em(&cofre, Provedor::Claude, "sk-ant-123").unwrap();
        assert_eq!(cofre.ler(Provedor::Claude).unwrap().as_deref(), Some("sk-ant-123"));
        cofre.apagar(Provedor::Claude).unwrap();
        assert_eq!(cofre.ler(Provedor::Claude).unwrap(), None);
    }

    #[test]
    fn chave_vazia_ou_so_espacos_e_recusada() {
        let cofre = CofreMemoria::default();
        for chave in ["", "   ", "\n\t"] {
            assert_eq!(guardar_chave_em(&cofre, Provedor::Gemini, chave), Err("Cole a chave antes de guardar.".to_string()));
        }
        assert_eq!(cofre.ler(Provedor::Gemini).unwrap(), None);
    }

    #[test]
    fn chave_e_guardada_sem_espacos_nas_pontas() {
        let cofre = CofreMemoria::default();
        guardar_chave_em(&cofre, Provedor::Openai, "  sk-abc \n").unwrap();
        assert_eq!(cofre.ler(Provedor::Openai).unwrap().as_deref(), Some("sk-abc"));
    }

    #[test]
    fn chaves_guardadas_lista_so_quem_tem_chave() {
        let cofre = CofreMemoria::default();
        guardar_chave_em(&cofre, Provedor::Openai, "sk-1").unwrap();
        guardar_chave_em(&cofre, Provedor::Claude, "sk-2").unwrap();
        assert_eq!(chaves_guardadas_em(&cofre), vec![Provedor::Claude, Provedor::Openai]);
    }
}
