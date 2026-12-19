//! IA do usuário (Claude, Gemini ou GPT): chaves no cofre do Windows e chamadas aos provedores.
//! Toda chamada sai daqui; a chave nunca volta para a interface.

pub mod cofre;
pub mod imagem;

use serde::{Deserialize, Serialize};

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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn provedor_vira_texto_minusculo_no_json() {
        assert_eq!(serde_json::to_string(&Provedor::Openai).unwrap(), "\"openai\"");
        assert_eq!(serde_json::from_str::<Provedor>("\"claude\"").unwrap(), Provedor::Claude);
        assert_eq!(Provedor::Openai.nome(), "GPT");
    }
}
