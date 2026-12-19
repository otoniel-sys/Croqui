/** Arquivo do mapa (`.mapa.json`), pelo lado Rust. */
import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import type { Mapa } from '../model/esquema';

const FILTROS = [{ name: 'Mapa do Croqui', extensions: ['json'] }];

const comBarras = (caminho: string) => caminho.replaceAll('\\', '/');

/** Copia as imagens para a pasta do mapa e grava. `faltando`: imagens que não existem mais. */
export function salvarProjeto(caminho: string, mapa: Mapa): Promise<{ faltando: string[] }> {
  return invoke<{ faltando: string[] }>('salvar_projeto', { caminho, mapa });
}

/** Lê o mapa com os caminhos das imagens completos. O mapa ainda precisa ser validado. */
export function lerProjeto(caminho: string): Promise<{ mapa: unknown; faltando: string[] }> {
  return invoke<{ mapa: unknown; faltando: string[] }>('ler_projeto', { caminho });
}

/** Janela do Windows para escolher um mapa. `null` se o usuário cancelar. */
export async function escolherArquivoParaAbrir(): Promise<string | null> {
  const caminho = await open({ title: 'Abrir mapa', multiple: false, directory: false, filters: FILTROS });
  return typeof caminho === 'string' ? comBarras(caminho) : null;
}

/** Janela do Windows para escolher onde salvar. `null` se o usuário cancelar. */
export async function escolherOndeSalvar(sugestao: string): Promise<string | null> {
  const caminho = await save({ title: 'Salvar mapa', defaultPath: sugestao, filters: FILTROS });
  return caminho ? comBarras(caminho) : null;
}
