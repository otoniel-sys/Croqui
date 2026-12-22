/**
 * Desenha o token genérico num <canvas> e o grava pelo Rust, na pasta de dados do app. Cada
 * categoria e inicial é desenhada uma vez por sessão; o arquivo é regravado ao abrir o app de novo.
 */
import { invoke } from '@tauri-apps/api/core';
import { corDoTema } from '../editor/corDoTema';
import { COR_DO_GENERICO, arquivoDoGenerico, inicialDoNome } from '../gerador/tokenGenerico';
import type { ImagemDeToken } from '../gerador/montar';
import type { CategoriaToken } from '../model/esquema';

const LADO = 256;
const feitos = new Map<string, Promise<ImagemDeToken>>();

async function desenhar(categoria: CategoriaToken, inicial: string): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = LADO;
  canvas.height = LADO;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível desenhar o token genérico.');
  const borda = LADO * 0.04;
  ctx.beginPath();
  ctx.arc(LADO / 2, LADO / 2, LADO / 2 - borda, 0, Math.PI * 2);
  ctx.fillStyle = corDoTema(COR_DO_GENERICO[categoria]);
  ctx.fill();
  ctx.lineWidth = borda;
  ctx.strokeStyle = corDoTema('--cor-borda-controle');
  ctx.stroke();
  ctx.fillStyle = corDoTema('--cor-texto-primaria');
  ctx.font = `600 ${LADO * 0.5}px ${corDoTema('--fonte-titulo')}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(inicial, LADO / 2, LADO / 2 + LADO * 0.03);
  const blob = await new Promise<Blob | null>((resolver) => canvas.toBlob(resolver, 'image/png'));
  if (!blob) throw new Error('Não foi possível desenhar o token genérico.');
  return new Uint8Array(await blob.arrayBuffer());
}

export function garantirTokenGenerico(categoria: CategoriaToken, nome: string): Promise<ImagemDeToken> {
  const inicial = inicialDoNome(nome);
  const arquivo = arquivoDoGenerico(categoria, inicial);
  const guardado = feitos.get(arquivo);
  if (guardado) return guardado;
  const pedido = (async () => {
    const png = await desenhar(categoria, inicial);
    const caminho = await invoke<string>('salvar_token_generico', { nome: arquivo, png: Array.from(png) });
    return { arquivo: caminho, larguraPx: LADO, alturaPx: LADO };
  })();
  feitos.set(arquivo, pedido);
  pedido.catch(() => feitos.delete(arquivo));
  return pedido;
}
