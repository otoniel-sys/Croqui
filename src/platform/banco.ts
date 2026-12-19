/** `banco.json`: as leituras dos locais, pelo lado Rust. */
import { invoke } from '@tauri-apps/api/core';
import type { LeituraMapa } from '../gerador/leitura';

export function lerBanco(): Promise<{ versao: number; leituras: Record<string, unknown> }> {
  return invoke('ler_banco');
}

export function salvarLeitura(id: string, leitura: LeituraMapa): Promise<void> {
  return invoke('salvar_leitura', { id, leitura });
}

export function esquecerLeitura(id: string): Promise<void> {
  return invoke('esquecer_leitura', { id });
}
