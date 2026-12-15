import { describe, expect, it } from 'vitest';
import { colocarImagem, garantirImagem } from './colocar';
import { mapaDeExemplo } from './mapaDeExemplo';

function contador() {
  let n = 0;
  return () => `novo${++n}`;
}

const zumbi = { arquivo: 'C:/t/Zumbi.png', larguraPx: 256, alturaPx: 256 };

describe('garantirImagem', () => {
  it('acrescenta uma imagem nova', () => {
    const { mapa, imagemId } = garantirImagem(mapaDeExemplo(), zumbi, contador());
    expect(imagemId).toBe('novo1');
    expect(mapa.imagens.novo1).toEqual({ id: 'novo1', ...zumbi });
  });

  it('reaproveita a imagem que já está no mapa', () => {
    const original = mapaDeExemplo();
    const { mapa, imagemId } = garantirImagem(
      original,
      { arquivo: 'C:/mapas/barril.png', larguraPx: 140, alturaPx: 140 },
      contador(),
    );
    expect(imagemId).toBe('img1');
    expect(mapa).toBe(original);
  });
});

describe('colocarImagem', () => {
  it('token encaixado na grade, com a categoria pedida e o nome do arquivo', () => {
    const { mapa, id } = colocarImagem(
      mapaDeExemplo(),
      zumbi,
      { x: 3.2, y: 2.9 },
      { como: 'token', categoria: 'criatura', encaixar: true },
      contador(),
    );
    const token = mapa.tokens.find((t) => t.id === id);
    expect(token).toMatchObject({ x: 3.5, y: 2.5, w: 1, h: 1, categoria: 'criatura', nome: 'Zumbi' });
  });

  it('prop na camada pedida, com o tamanho da imagem, no fim da lista', () => {
    const { mapa, id } = colocarImagem(
      mapaDeExemplo(),
      { arquivo: 'C:/p/Mesa longa.png', larguraPx: 280, alturaPx: 140 },
      { x: 5, y: 4 },
      { como: 'prop', camadaId: 'c2', encaixar: true },
      contador(),
    );
    expect(mapa.props.at(-1)).toMatchObject({ id, w: 2, h: 1, camadaId: 'c2', nome: 'Mesa longa' });
  });

  it('sem encaixe, o centro fica exatamente onde foi solto', () => {
    const { mapa, id } = colocarImagem(
      mapaDeExemplo(),
      zumbi,
      { x: 3.2, y: 2.9 },
      { como: 'token', categoria: 'npc', encaixar: false },
      contador(),
    );
    expect(mapa.tokens.find((t) => t.id === id)).toMatchObject({ x: 3.2, y: 2.9 });
  });

  it('solto fora do mapa, fica inteiro dentro dele', () => {
    const { mapa, id } = colocarImagem(
      mapaDeExemplo(),
      zumbi,
      { x: -4, y: 99 },
      { como: 'token', categoria: 'npc', encaixar: true },
      contador(),
    );
    expect(mapa.tokens.find((t) => t.id === id)).toMatchObject({ x: 0.5, y: 7.5 });
  });

  it('camada inexistente não muda nada', () => {
    const original = mapaDeExemplo();
    const resultado = colocarImagem(original, zumbi, { x: 1, y: 1 }, { como: 'prop', camadaId: 'zz', encaixar: true });
    expect(resultado.id).toBeNull();
    expect(resultado.mapa).toBe(original);
  });

  it('a mesma imagem solta duas vezes entra uma vez só em imagens', () => {
    const gerar = contador();
    const opcoes = { como: 'token', categoria: 'npc', encaixar: true } as const;
    const primeiro = colocarImagem(mapaDeExemplo(), zumbi, { x: 1, y: 1 }, opcoes, gerar);
    const segundo = colocarImagem(primeiro.mapa, zumbi, { x: 2, y: 1 }, opcoes, gerar);
    expect(Object.values(segundo.mapa.imagens).filter((i) => i.arquivo === zumbi.arquivo)).toHaveLength(1);
    expect(segundo.mapa.tokens).toHaveLength(4);
  });
});

describe('colocarImagem perto da borda', () => {
  it.each([
    [200, 200],
    [280, 140],
    [210, 210],
  ])('prop de %i×%i px solto fora do mapa fica inteiro dentro e encaixado', (larguraPx, alturaPx) => {
    for (const centro of [{ x: -4, y: 99 }, { x: 99, y: -4 }]) {
      const { mapa, id } = colocarImagem(
        mapaDeExemplo(),
        { arquivo: 'C:/p/x.png', larguraPx, alturaPx },
        centro,
        { como: 'prop', camadaId: 'c2', encaixar: true },
        contador(),
      );
      const p = mapa.props.find((o) => o.id === id);
      if (!p) throw new Error('prop não entrou');
      expect(p.x - p.w / 2).toBeGreaterThanOrEqual(0);
      expect(p.y - p.h / 2).toBeGreaterThanOrEqual(0);
      expect(p.x + p.w / 2).toBeLessThanOrEqual(10);
      expect(p.y + p.h / 2).toBeLessThanOrEqual(8);
    }
  });
});
