import { describe, expect, it } from 'vitest';
import { COR_DO_GENERICO, arquivoDoGenerico, inicialDoNome } from './tokenGenerico';

describe('token genérico', () => {
  it('a inicial é a primeira letra ou número, sem acento e maiúscula', () => {
    expect(inicialDoNome('Ébano')).toBe('E');
    expect(inicialDoNome('  3 zumbis')).toBe('3');
    expect(inicialDoNome('…')).toBe('?');
    expect(inicialDoNome('')).toBe('?');
  });

  it('o arquivo leva a categoria e a inicial em minúsculas; sem inicial, x', () => {
    expect(arquivoDoGenerico('criatura', 'Z')).toBe('criatura-z.png');
    expect(arquivoDoGenerico('item', '?')).toBe('item-x.png');
    expect(arquivoDoGenerico('npc', '7')).toBe('npc-7.png');
  });

  it('cada categoria tem a sua cor do tema', () => {
    expect(COR_DO_GENERICO).toEqual({
      jogador: '--cor-token-jogador',
      npc: '--cor-token-npc',
      criatura: '--cor-token-criatura',
      item: '--cor-token-item',
    });
  });
});
