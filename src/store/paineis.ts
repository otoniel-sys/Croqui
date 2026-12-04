export const LARGURA_MINIMA = 200;
export const LARGURA_MAXIMA = 480;
export const LARGURA_PADRAO = 264;

export function limitarLargura(largura: number): number {
  return Math.min(LARGURA_MAXIMA, Math.max(LARGURA_MINIMA, largura));
}
