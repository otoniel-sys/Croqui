/** Arquivo do mapa (`.mapa.json`), pelo lado Rust. */
import { invoke, isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ask, open, save } from '@tauri-apps/plugin-dialog';
import type { Mapa } from '../model/esquema';

const FILTROS = [{ name: 'Mapa do Croqui', extensions: ['json'] }];

const comBarras = (caminho: string) => caminho.replaceAll('\\', '/');

/** Caminho no mapa → cópia na pasta do mapa. */
export type Copias = Record<string, string>;

/**
 * Copia as imagens para a pasta do mapa e grava. `copias` (do salvamento anterior) acha a cópia de
 * uma imagem cuja origem sumiu. Devolve as imagens que não existem mais e as cópias desta vez.
 */
export function salvarProjeto(
  caminho: string,
  mapa: Mapa,
  copias: Copias,
): Promise<{ faltando: string[]; copias: Copias }> {
  return invoke<{ faltando: string[]; copias: Copias }>('salvar_projeto', { caminho, mapa, copias });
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

export function existeArquivo(caminho: string): Promise<boolean> {
  return invoke<boolean>('existe_arquivo', { caminho });
}

/** Pergunta do Windows antes de gravar por cima de outro mapa. */
export function confirmarSubstituir(nome: string): Promise<boolean> {
  return ask(`Já existe um mapa chamado "${nome}" nesta pasta. Quer substituí-lo?`, {
    title: 'Substituir mapa?',
    kind: 'warning',
    okLabel: 'Substituir',
    cancelLabel: 'Cancelar',
  });
}

/** Fora do app (no navegador, durante o desenvolvimento) não há janela do Tauri. */
const janela = () => (isTauri() ? getCurrentWindow() : null);

export async function definirTituloJanela(titulo: string): Promise<void> {
  await janela()?.setTitle(titulo);
}

/**
 * Chama `antes` quando o usuário pede para fechar a janela; se ela devolver `false`, a janela
 * continua aberta. Devolve a função que desliga o aviso.
 */
export async function aoPedirFechar(antes: () => boolean): Promise<() => void> {
  const atual = janela();
  if (!atual) return () => {};
  return atual.onCloseRequested((evento) => {
    if (!antes()) evento.preventDefault();
  });
}

/** Fecha sem perguntar de novo (depois de salvar ou descartar). */
export async function fecharJanelaDeVez(): Promise<void> {
  await janela()?.destroy();
}
