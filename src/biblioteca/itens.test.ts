import { describe, expect, it } from 'vitest';
import type { PastaBiblioteca } from '../platform/biblioteca';
import { adicionarPasta, categoriaDoToken, criarItens, etiquetasDoCaminho, filtrarItens, type Filtro } from './itens';

describe('etiquetasDoCaminho', () => {
  it('etiquetas saem das subpastas e do nome, sem acento', () => {
    expect(etiquetasDoCaminho('C:/Tokens/Criaturas/Zumbi de Sangue.png', 'C:/Tokens')).toEqual([
      'criaturas', 'zumbi', 'de', 'sangue',
    ]);
    expect(etiquetasDoCaminho('C:\\Mapas\\Porão  duplo\\cripta_noite.webp', 'c:/mapas')).toEqual([
      'porao', 'duplo', 'cripta', 'noite',
    ]);
  });

  it('fora da pasta raiz, usa só o nome do arquivo', () => {
    expect(etiquetasDoCaminho('D:/outro/zumbi.sangue.webp', 'C:/Tokens')).toEqual(['zumbi', 'sangue']);
  });
});

const tokens: PastaBiblioteca = { caminho: 'C:/Tokens', categoria: 'tokens' };
const mapas: PastaBiblioteca = { caminho: 'C:/Mapas', categoria: 'mapas' };
const itens = [
  ...criarItens(tokens, [
    { caminho: 'C:/Tokens/Criaturas/Zumbi de Sangue.png', larguraPx: 256, alturaPx: 256 },
    { caminho: 'C:/Tokens/NPCs/Cultista.png', larguraPx: 256, alturaPx: 256 },
  ]),
  ...criarItens(mapas, [{ caminho: 'C:/Mapas/Porão.jpg', larguraPx: 2800, alturaPx: 2100 }]),
];
const filtro = (mudanca: Partial<Filtro>): Filtro => ({
  categoria: 'tokens', busca: '', soFavoritos: false, ...mudanca,
});
const nomes = (lista: { nome: string }[]) => lista.map((item) => item.nome);

describe('criarItens', () => {
  it('guarda pasta, categoria, nome e etiquetas', () => {
    expect(itens[0]).toEqual({
      caminho: 'C:/Tokens/Criaturas/Zumbi de Sangue.png', larguraPx: 256, alturaPx: 256,
      pasta: 'C:/Tokens', categoria: 'tokens', nome: 'Zumbi de Sangue',
      etiquetas: ['criaturas', 'zumbi', 'de', 'sangue'],
    });
  });
});

describe('filtrarItens', () => {
  it('busca acha por pedaço de palavra, sem acento, todas as palavras', () => {
    expect(nomes(filtrarItens(itens, filtro({ busca: 'zumb sang' }), new Set()))).toEqual(['Zumbi de Sangue']);
    expect(nomes(filtrarItens(itens, filtro({ busca: 'criat' }), new Set()))).toEqual(['Zumbi de Sangue']);
    expect(filtrarItens(itens, filtro({ busca: 'cultista zumbi' }), new Set())).toEqual([]);
    expect(nomes(filtrarItens(itens, filtro({ categoria: 'mapas', busca: 'PORAO' }), new Set()))).toEqual(['Porão']);
  });

  it('filtra pela categoria e por favoritos, em ordem alfabética', () => {
    expect(nomes(filtrarItens(itens, filtro({}), new Set()))).toEqual(['Cultista', 'Zumbi de Sangue']);
    const favoritos = new Set(['C:/Tokens/Criaturas/Zumbi de Sangue.png']);
    expect(nomes(filtrarItens(itens, filtro({ soFavoritos: true }), favoritos))).toEqual(['Zumbi de Sangue']);
  });

  it('busca vazia mostra tudo da categoria', () => {
    expect(nomes(filtrarItens(itens, filtro({ categoria: 'mapas', busca: '   ' }), new Set()))).toEqual(['Porão']);
  });
});

describe('adicionarPasta', () => {
  it('não aceita a mesma pasta duas vezes, nem com barras e maiúsculas diferentes', () => {
    const resultado = adicionarPasta([mapas], { caminho: 'c:\\mapas\\', categoria: 'tokens' });
    expect(resultado).toEqual({ erro: expect.stringContaining('Mapas') });
  });

  it('aceita pasta nova', () => {
    expect(adicionarPasta([mapas], tokens)).toEqual({ pastas: [mapas, tokens] });
  });
});

describe('adicionarPasta com pastas uma dentro da outra', () => {
  it('não aceita subpasta de uma pasta que já está na biblioteca', () => {
    const resultado = adicionarPasta([mapas], { caminho: `${mapas.caminho}/Patreon`, categoria: 'tokens' });
    expect(resultado).toEqual({ erro: expect.stringContaining('dentro') });
  });

  it('não aceita a pasta-mãe de uma pasta que já está na biblioteca', () => {
    const filha = { caminho: `${mapas.caminho}/Patreon`, categoria: 'mapas' as const };
    const resultado = adicionarPasta([filha], mapas);
    expect(resultado).toEqual({ erro: expect.stringContaining('Patreon') });
  });

  it('aceita pasta irmã com nome que começa igual', () => {
    const irma = { caminho: `${mapas.caminho} antigos`, categoria: 'mapas' as const };
    expect(adicionarPasta([mapas], irma)).toEqual({ pastas: [mapas, irma] });
  });

  it('pastas diferentes só no acento são pastas diferentes', () => {
    const porao = { caminho: 'C:/Porão', categoria: 'mapas' as const };
    const porao2 = { caminho: 'C:/Porao', categoria: 'mapas' as const };
    expect(adicionarPasta([porao], porao2)).toEqual({ pastas: [porao, porao2] });
  });
});

describe('etiquetas com parênteses e colchetes', () => {
  it('"Cripta (Noite) [Gridless]" vira cripta, noite e gridless', () => {
    expect(etiquetasDoCaminho('C:/M/Cripta (Noite) [Gridless].png', 'C:/M')).toEqual(['cripta', 'noite', 'gridless']);
  });
});

describe('filtrarItens com a mesma imagem vinda de duas pastas', () => {
  it('mostra cada imagem uma vez só (biblioteca salva antes de barrar pasta dentro de pasta)', () => {
    const filha = criarItens({ caminho: 'C:/Tokens/NPCs', categoria: 'tokens' }, [
      { caminho: 'C:/Tokens/NPCs/Cultista.png', larguraPx: 256, alturaPx: 256 },
    ]);
    expect(nomes(filtrarItens([...itens, ...filha], filtro({}), new Set()))).toEqual(['Cultista', 'Zumbi de Sangue']);
  });
});

describe('categoriaDoToken', () => {
  it('a primeira etiqueta conhecida decide; sem nenhuma, é NPC', () => {
    expect(categoriaDoToken(['criaturas', 'zumbi'])).toBe('criatura');
    expect(categoriaDoToken(['agentes'])).toBe('jogador');
    expect(categoriaDoToken(['itens', 'faca'])).toBe('item');
    expect(categoriaDoToken(['cultista'])).toBe('npc');
  });
});
