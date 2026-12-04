import { describe, expect, it } from 'vitest';
import {
  criarMapa,
  nomeDoArquivo,
  novaCamada,
  novaNevoa,
  novoProp,
  novoToken,
  tamanhoInicialProp,
} from './criar';
import { validarMapa, type Imagem } from './esquema';
import { mapaDeExemplo } from './mapaDeExemplo';

const barril: Imagem = { id: 'img1', arquivo: 'C:/mapas/barril.png', larguraPx: 140, alturaPx: 140 };
const mesa: Imagem = { id: 'img2', arquivo: 'C:/mapas/mesa.png', larguraPx: 280, alturaPx: 140 };

describe('criarMapa', () => {
  it('cria um mapa válido com uma camada e nada dentro', () => {
    const mapa = criarMapa({ nome: 'Mansão', colunas: 20, linhas: 15 });
    expect(validarMapa(mapa).ok).toBe(true);
    expect(mapa.grid).toEqual({ colunas: 20, linhas: 15, pxPorQuadrado: 140 });
    expect(mapa.background.tipo).toBe('cor');
    expect(mapa.camadas).toHaveLength(1);
    expect(mapa.props).toEqual([]);
    expect(mapa.tokens).toEqual([]);
    expect(mapa.fog).toEqual([]);
  });

  it('aceita fundo de imagem junto com a imagem', () => {
    const mapa = criarMapa({
      nome: 'Porão',
      colunas: 10,
      linhas: 10,
      fundo: { tipo: 'imagem', imagemId: 'img2' },
      imagens: [mesa],
    });
    expect(validarMapa(mapa).ok).toBe(true);
    expect(mapa.imagens.img2).toEqual(mesa);
  });

  it('recusa grade fora de 1 a 100 quadrados', () => {
    expect(() => criarMapa({ nome: 'x', colunas: 0, linhas: 10 })).toThrow(RangeError);
    expect(() => criarMapa({ nome: 'x', colunas: 10, linhas: 101 })).toThrow(RangeError);
    expect(() => criarMapa({ nome: 'x', colunas: 2.5, linhas: 10 })).toThrow(RangeError);
  });

  it('recusa fundo com imagem que não foi passada', () => {
    expect(() =>
      criarMapa({ nome: 'x', colunas: 10, linhas: 10, fundo: { tipo: 'imagem', imagemId: 'img9' } }),
    ).toThrow();
  });
});

describe('tamanhoInicialProp', () => {
  const grid = { colunas: 20, linhas: 15, pxPorQuadrado: 140 };

  it('usa o tamanho da imagem dividido pelos pixels do quadrado', () => {
    expect(tamanhoInicialProp(mesa, grid)).toEqual({ w: 2, h: 1 });
  });

  it('reduz, mantendo a proporção, o que for maior que o mapa', () => {
    const enorme: Imagem = { ...mesa, larguraPx: 40 * 140, alturaPx: 10 * 140 };
    expect(tamanhoInicialProp(enorme, grid)).toEqual({ w: 20, h: 5 });
  });
});

describe('novoProp e novoToken', () => {
  it('prop nasce no tamanho da imagem, na camada pedida, com nome do arquivo', () => {
    const mapa = mapaDeExemplo();
    const prop = novoProp(mapa, mesa, { x: 4, y: 3 }, 'c2');
    expect(prop).toMatchObject({
      nome: 'mesa', imagemId: 'img2', x: 4, y: 3, w: 2, h: 1, rotacao: 0, camadaId: 'c2',
    });
    expect(prop.id).not.toBe('');
  });

  it('token nasce com 1 × 1 quadrado e sem descrição', () => {
    const token = novoToken(mesa, { x: 2.5, y: 2.5 }, 'npc');
    expect(token).toMatchObject({
      nome: 'mesa', imagemId: 'img2', x: 2.5, y: 2.5, w: 1, h: 1, rotacao: 0,
      categoria: 'npc', descricao: '',
    });
  });

  it('cada objeto novo recebe um id diferente', () => {
    const a = novoToken(barril, { x: 0.5, y: 0.5 }, 'item');
    const b = novoToken(barril, { x: 0.5, y: 0.5 }, 'item');
    expect(a.id).not.toBe(b.id);
  });
});

describe('novaCamada e novaNevoa', () => {
  it('camada nasce visível e destravada', () => {
    expect(novaCamada('Sangue')).toMatchObject({ nome: 'Sangue', visivel: true, travada: false });
  });

  it('névoa guarda o canto e o tamanho', () => {
    expect(novaNevoa({ x: 1, y: 2, w: 3, h: 4 })).toMatchObject({
      tipo: 'retangulo', x: 1, y: 2, w: 3, h: 4,
    });
  });
});

describe('nomeDoArquivo', () => {
  it('tira a pasta e a extensão', () => {
    expect(nomeDoArquivo('C:/mapas/Barril de madeira.png')).toBe('Barril de madeira');
    expect(nomeDoArquivo('C:\\mapas\\tokens\\zumbi.sangue.webp')).toBe('zumbi.sangue');
    expect(nomeDoArquivo('sem-extensao')).toBe('sem-extensao');
  });
});
