/**
 * IA do usuário, pelo lado Rust. A chave só passa por aqui uma vez, ao guardar; nenhum comando a
 * devolve. As chamadas aos provedores também saem do Rust.
 */
import { invoke } from '@tauri-apps/api/core';

export type Provedor = 'claude' | 'gemini' | 'openai';
export const PROVEDORES: readonly Provedor[] = ['claude', 'gemini', 'openai'];
export const ROTULO_PROVEDOR: Record<Provedor, string> = { claude: 'Claude', gemini: 'Gemini', openai: 'GPT' };
/** Gemini e GPT trocam de nome de modelo rápido demais: o usuário escolhe da lista do Testar. */
export const MODELO_PADRAO: Partial<Record<Provedor, string>> = { claude: 'claude-opus-5-5' };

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

/** Pedido neutro: o Rust põe a chave, prepara a imagem e chama o provedor. */
export type PedidoIa = {
  provedor: Provedor;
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

/** Texto da resposta do provedor (o JSON pedido no esquema). */
export function pedirIa(pedido: PedidoIa): Promise<string> {
  return comErroIa(invoke<string>('pedir_ia', { pedido }));
}
