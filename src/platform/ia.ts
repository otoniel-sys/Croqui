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
