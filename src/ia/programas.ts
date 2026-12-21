/** Os programas oficiais que usam a assinatura do usuário: nomes, instalação e quando não dá para ler. */
import type { Provedor, Situacao } from '../platform/ia';

export type Programa = {
  nome: string;
  /** O que rodar no terminal para entrar na conta. */
  comando: string;
  /** Comando oficial de instalação, para o PowerShell. */
  instalar: string;
};

const PROGRAMAS: Partial<Record<Provedor, Programa>> = {
  claude: { nome: 'Claude Code', comando: 'claude', instalar: 'irm https://claude.ai/install.ps1 | iex' },
  gemini: { nome: 'Antigravity', comando: 'agy', instalar: 'irm https://antigravity.google/cli/install.ps1 | iex' },
};

export function programaDe(provedor: Provedor): Programa | null {
  return PROGRAMAS[provedor] ?? null;
}

/** Por que não dá para ler com este login; `null` se dá. Login de API nunca passa: seria cobrado. */
export function recusaDoLogin(provedor: Provedor, situacao: Situacao, aceitaDesconhecido: boolean): string | null {
  const nome = programaDe(provedor)?.nome ?? 'programa oficial';
  switch (situacao) {
    case 'pronto':
      return null;
    case 'desconhecido':
      return aceitaDesconhecido ? null : `Não deu para confirmar que o login do ${nome} é do seu plano. Confira em Configurações de IA.`;
    case 'loginApi':
      return `O ${nome} está logado com chave de API, que é cobrada à parte. Entre com o seu plano para ler por aqui.`;
    case 'semLogin':
      return `O ${nome} está sem login. Veja como entrar em Configurações de IA.`;
    case 'naoEncontrado':
      return `O ${nome} não foi encontrado neste computador. Veja como instalar em Configurações de IA.`;
  }
}
