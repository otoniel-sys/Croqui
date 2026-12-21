/**
 * IA do usuário, pelo lado Rust. A chave só passa por aqui uma vez, ao guardar; nenhum comando a
 * devolve. As chamadas aos provedores também saem do Rust.
 */
import { invoke } from '@tauri-apps/api/core';

export type Provedor = 'claude' | 'gemini' | 'openai';
export const PROVEDORES: readonly Provedor[] = ['claude', 'gemini', 'openai'];
export const ROTULO_PROVEDOR: Record<Provedor, string> = { claude: 'Claude', gemini: 'Gemini', openai: 'GPT' };
/** Modelo da API. Gemini e GPT trocam de nome rápido demais: o usuário escolhe da lista do Testar. */
export const MODELO_PADRAO: Partial<Record<Provedor, string>> = { claude: 'claude-haiku-5-5' };

/** `assinatura`: pelo programa oficial, com o plano do usuário. `api`: com a chave, cobrada por uso. */
export type Conexao = 'assinatura' | 'api';
/** Login do programa oficial. `loginApi`: entrou com chave de API, que é cobrada à parte. */
export type Situacao = 'pronto' | 'semLogin' | 'naoEncontrado' | 'loginApi' | 'desconhecido';
/** Parte da cota já usada (0 a 100). `renova` vem como o programa informou; ver `quandoRenova`. */
export type JanelaCota = { janela: 'sessao' | 'semana'; usado: number; renova: string | null };
export type RespostaIa = {
  /** O JSON pedido no esquema. */
  texto: string;
  cota: JanelaCota[] | null;
};

export type ErroIa = { tipo: 'chave' | 'limite' | 'rede' | 'recusa' | 'resposta' | 'outro'; mensagem: string };

const TIPOS_DE_ERRO: readonly string[] = ['chave', 'limite', 'rede', 'recusa', 'resposta', 'outro'];

export function eErroIa(valor: unknown): valor is ErroIa {
  if (typeof valor !== 'object' || valor === null) return false;
  const { tipo, mensagem } = valor as Record<string, unknown>;
  return typeof tipo === 'string' && TIPOS_DE_ERRO.includes(tipo) && typeof mensagem === 'string';
}

export function guardarChave(provedor: Provedor, chave: string): Promise<void> {
  return invoke('guardar_chave', { provedor, chave });
}

export function apagarChave(provedor: Provedor): Promise<void> {
  return invoke('apagar_chave', { provedor });
}

export function chavesGuardadas(): Promise<Provedor[]> {
  return invoke<Provedor[]>('chaves_guardadas');
}

/** Pedido neutro: o Rust prepara a imagem e fala com o provedor pela conexão escolhida. */
export type PedidoIa = {
  provedor: Provedor;
  conexao: Conexao;
  modelo: string;
  instrucoes: string;
  texto: string;
  imagem: { caminho: string; colunas: number; linhas: number } | null;
  esquema: unknown;
};

/** O Rust rejeita com um `ErroIa`; qualquer outra rejeição vira `ErroIa` do tipo `outro`. */
async function comErroIa<T>(chamada: Promise<T>): Promise<T> {
  try {
    return await chamada;
  } catch (erro) {
    if (eErroIa(erro)) throw erro;
    const mensagem = typeof erro === 'string' ? erro : erro instanceof Error ? erro.message : 'Erro desconhecido.';
    throw { tipo: 'outro', mensagem } satisfies ErroIa;
  }
}

/** Modelos que a chave guardada pode usar. */
export function testarIa(provedor: Provedor): Promise<string[]> {
  return comErroIa(invoke<string[]>('testar_ia', { provedor }));
}

export function pedirIa(pedido: PedidoIa): Promise<RespostaIa> {
  return comErroIa(invoke<RespostaIa>('pedir_ia', { pedido }));
}

/** Pergunta ao programa oficial se há login. Não gasta tokens. */
export function situacaoAssinatura(provedor: Provedor): Promise<Situacao> {
  return invoke<Situacao>('situacao_assinatura', { provedor });
}

/** Cota do plano já usada; `null` se não deu para saber. Não gasta tokens. */
export function cotaIa(provedor: Provedor, modelo: string): Promise<JanelaCota[] | null> {
  return invoke<JanelaCota[] | null>('cota_ia', { provedor, modelo });
}
