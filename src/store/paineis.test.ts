import { describe, expect, it } from 'vitest';
import { LARGURA_MAXIMA, LARGURA_MINIMA, limitarLargura } from './paineis';

describe('limitarLargura', () => {
  it('mantém valores dentro do intervalo', () => {
    expect(limitarLargura(300)).toBe(300);
  });

  it('corta valores fora do intervalo', () => {
    expect(limitarLargura(10)).toBe(LARGURA_MINIMA);
    expect(limitarLargura(5000)).toBe(LARGURA_MAXIMA);
  });
});
