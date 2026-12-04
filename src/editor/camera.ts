/**
 * Câmera do editor, em funções puras. Um ponto do mapa (em pixels do mapa) aparece na tela em
 * `mapa × zoom + (x, y)`.
 */
import type { Grade } from '../model/esquema';

export type Camera = { x: number; y: number; zoom: number };
export type Ponto = { x: number; y: number };
export type Tamanho = { largura: number; altura: number };

export const ZOOM_MIN = 0.02;
export const ZOOM_MAX = 4;
/** Espaço, em pixels de tela, entre o mapa enquadrado e a borda do canvas. */
export const MARGEM_ENQUADRAR = 32;
/** Quanto cada unidade de rolagem muda o zoom. Serve para roda de mouse e para touchpad. */
const SENSIBILIDADE_RODA = 0.0015;

export function limitarZoom(zoom: number): number {
  if (Number.isNaN(zoom)) return ZOOM_MIN;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
}

export function telaParaMapa(camera: Camera, ponto: Ponto): Ponto {
  return { x: (ponto.x - camera.x) / camera.zoom, y: (ponto.y - camera.y) / camera.zoom };
}

/** Muda o zoom mantendo parado o ponto do mapa que está embaixo de `ponto` (o mouse). */
export function zoomNoPonto(camera: Camera, zoom: number, ponto: Ponto): Camera {
  const novoZoom = limitarZoom(zoom);
  const fixo = telaParaMapa(camera, ponto);
  return { zoom: novoZoom, x: ponto.x - fixo.x * novoZoom, y: ponto.y - fixo.y * novoZoom };
}

/** Fator de zoom de uma rolagem. Rolar para cima (delta negativo) aproxima. */
export function fatorDaRoda(deltaY: number): number {
  return Math.exp(-deltaY * SENSIBILIDADE_RODA);
}

/** Câmera que mostra o mapa inteiro, centralizado na tela. */
export function enquadrar(mapa: Tamanho, tela: Tamanho, margem = MARGEM_ENQUADRAR): Camera {
  const zoom = limitarZoom(
    Math.min((tela.largura - 2 * margem) / mapa.largura, (tela.altura - 2 * margem) / mapa.altura),
  );
  return {
    zoom,
    x: (tela.largura - mapa.largura * zoom) / 2,
    y: (tela.altura - mapa.altura * zoom) / 2,
  };
}

/** Quadrado (contado do zero) que contém o ponto do mapa, ou `null` fora do mapa. */
export function quadradoSob(ponto: Ponto, grid: Grade): { coluna: number; linha: number } | null {
  const coluna = Math.floor(ponto.x / grid.pxPorQuadrado);
  const linha = Math.floor(ponto.y / grid.pxPorQuadrado);
  if (coluna < 0 || linha < 0 || coluna >= grid.colunas || linha >= grid.linhas) return null;
  return { coluna, linha };
}
