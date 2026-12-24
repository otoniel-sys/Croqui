import { describe, expect, it } from 'vitest';
import { validarMapa } from '../model/esquema';
import type { LeituraMapa } from './leitura';
import { montarFundo, montarMapaGerado, type TokenDoPlano } from './montar';
import type { PropDoPlano } from './plano';

function leitura(pasta: string, colunas: number, linhas: number, comodos: LeituraMapa['comodos'] = []): LeituraMapa {
  return {
    id: pasta,
    arquivo: `C:/m/${pasta}/mapa.jpg`,
    larguraPx: colunas * 100,
    alturaPx: linhas * 100,
    grade: { colunas, linhas, origem: 'nome' },
    descricao: '',
    etiquetas: [],
    comodos,
    ocupacao: Array.from({ length: linhas }, () => '.'.repeat(colunas)),
    passagens: [],
    provedor: 'claude',
    modelo: 'sonnet',
    lidoEm: 0,
    avisos: [],
  };
}

function ids() {
  let n = 0;
  return () => `id${++n}`;
}

describe('montarFundo', () => {
  it('um local vira fundo de imagem com a grade dele', () => {
    const fundo = montarFundo([leitura('Igreja', 13, 26)], 'leste', ids());
    expect(fundo.colunas).toBe(13);
    expect(fundo.linhas).toBe(26);
    expect(fundo.fundo).toEqual({ tipo: 'imagem', imagemId: 'id1' });
    expect(fundo.imagens).toEqual([{ id: 'id1', arquivo: 'C:/m/Igreja/mapa.jpg', larguraPx: 1300, alturaPx: 2600 }]);
  });

  it('dois locais a leste: lado a lado, alinhados pelo topo, sobra como parede', () => {
    const a = leitura('Casa', 10, 8, [{ nome: 'Sala', x: 0, y: 0, w: 5, h: 5 }]);
    const b = leitura('Porão', 6, 12, [{ nome: 'Sala', x: 1, y: 2, w: 3, h: 3 }, { nome: 'Celas', x: 0, y: 6, w: 6, h: 6 }]);
    const fundo = montarFundo([a, b], 'leste', ids());
    expect([fundo.colunas, fundo.linhas]).toEqual([16, 12]);
    expect(fundo.fundo.tipo === 'mosaico' && fundo.fundo.partes[1]).toMatchObject({ x: 10, y: 0, colunas: 6, linhas: 12 });
    for (let y = 8; y < 12; y++) expect(fundo.ocupacao[y]!.slice(0, 10)).toBe('#'.repeat(10));
    expect(fundo.ocupacao[0]).toBe('.'.repeat(16));
    expect(fundo.comodos).toEqual([
      { nome: 'Sala (Casa)', x: 0, y: 0, w: 5, h: 5 },
      { nome: 'Sala (Porão)', x: 11, y: 2, w: 3, h: 3 },
      { nome: 'Celas', x: 10, y: 6, w: 6, h: 6 },
    ]);
  });

  it('dois andares da mesma pasta: o cômodo repetido leva o nome do arquivo', () => {
    const terreo = { ...leitura('Igreja', 6, 6, [{ nome: 'Corredor', x: 0, y: 0, w: 2, h: 6 }]), arquivo: 'C:/m/Igreja/Igreja_Terreo.jpg' };
    const porao = { ...leitura('Igreja', 6, 6, [{ nome: 'Corredor', x: 0, y: 0, w: 2, h: 6 }]), id: 'p', arquivo: 'C:/m/Igreja/Igreja_Porao.jpg' };
    const fundo = montarFundo([terreo, porao], 'leste', ids());
    expect(fundo.comodos.map((c) => c.nome)).toEqual(['Corredor (Igreja_Terreo)', 'Corredor (Igreja_Porao)']);
  });

  it('dois locais ao sul: um embaixo do outro, alinhados pela esquerda', () => {
    const fundo = montarFundo([leitura('Casa', 10, 8), leitura('Porão', 6, 12)], 'sul', ids());
    expect([fundo.colunas, fundo.linhas]).toEqual([10, 20]);
    expect(fundo.fundo.tipo === 'mosaico' && fundo.fundo.partes[1]).toMatchObject({ x: 0, y: 8 });
    expect(fundo.ocupacao[10]).toBe(`${'.'.repeat(6)}####`);
  });

  it('juntos passam de 100 quadrados: só o primeiro, com aviso', () => {
    const fundo = montarFundo([leitura('Fazenda', 60, 20), leitura('Mata', 50, 20)], 'leste', ids());
    expect(fundo.colunas).toBe(60);
    expect(fundo.fundo.tipo).toBe('imagem');
    expect(fundo.avisos).toEqual(['Os dois locais juntos passam de 100 quadrados; usei só Fazenda.']);
  });
});

describe('montarMapaGerado', () => {
  const zumbi: TokenDoPlano = {
    nome: 'Zumbi de Sangue',
    categoria: 'criatura',
    quantidade: 3,
    tamanho: 1,
    descricao: 'Fome.',
    onde: 'qualquer',
  };
  const variacoes = [1, 2].map((n) => ({ arquivo: `C:/t/zumbi${n}.png`, larguraPx: 256, alturaPx: 256 }));

  it('dá um mapa válido, com a descrição, tokens numerados e variações em rodízio', () => {
    const base = leitura('Porão', 8, 6);
    base.ocupacao = ['########', '#......#', '#......#', '#......#', '#......#', '########'];
    const gerarId = ids();
    const fundo = montarFundo([base], 'leste', gerarId);
    const { mapa, avisos } = montarMapaGerado({
      nome: 'Porão do ritual',
      descricao: 'porão com zumbis',
      fundo,
      tokens: [zumbi],
      imagens: [variacoes],
      aleatorio: () => 0,
      gerarId,
    });
    expect(validarMapa(mapa).ok).toBe(true);
    expect(avisos).toEqual([]);
    expect(mapa.nome).toBe('Porão do ritual');
    expect(mapa.geracao).toEqual({ descricao: 'porão com zumbis' });
    expect(mapa.tokens.map((t) => t.nome)).toEqual(['Zumbi de Sangue 1', 'Zumbi de Sangue 2', 'Zumbi de Sangue 3']);
    const arquivos = mapa.tokens.map((t) => mapa.imagens[t.imagemId]!.arquivo);
    expect(arquivos).toEqual(['C:/t/zumbi1.png', 'C:/t/zumbi2.png', 'C:/t/zumbi1.png']);
    for (const token of mapa.tokens) {
      expect(token).toMatchObject({ w: 1, h: 1, categoria: 'criatura', descricao: 'Fome.' });
      expect(base.ocupacao[Math.floor(token.y)]![Math.floor(token.x)]).toBe('.');
    }
  });

  it('um token só não ganha número', () => {
    const gerarId = ids();
    const { mapa } = montarMapaGerado({
      nome: 'M',
      descricao: 'd',
      fundo: montarFundo([leitura('Sala', 4, 4)], 'leste', gerarId),
      tokens: [{ ...zumbi, quantidade: 1 }],
      imagens: [variacoes],
      gerarId,
    });
    expect(mapa.tokens.map((t) => t.nome)).toEqual(['Zumbi de Sangue']);
  });

  const circulo: PropDoPlano = { nome: 'Círculo ritual', quantidade: 1, tamanho: 3, piso: true, onde: 'Sala', etiquetas: [] };
  const pentagrama = { arquivo: 'C:/p/pentagrama.png', larguraPx: 400, alturaPx: 400 };
  const vela = { arquivo: 'C:/p/vela.png', larguraPx: 200, alturaPx: 400 };

  it('props entram na primeira camada, dentro do cômodo e sem parede', () => {
    const base = leitura('Sala', 8, 6, [{ nome: 'Sala', x: 1, y: 1, w: 6, h: 4 }]);
    base.ocupacao = ['########', '#......#', '#......#', '#......#', '#......#', '########'];
    const gerarId = ids();
    const { mapa, avisos } = montarMapaGerado({
      nome: 'M',
      descricao: 'd',
      fundo: montarFundo([base], 'leste', gerarId),
      tokens: [],
      imagens: [],
      props: [circulo, { ...circulo, nome: 'Vela', quantidade: 2, tamanho: 1, piso: false }],
      imagensProps: [[pentagrama], [vela]],
      aleatorio: () => 0,
      gerarId,
    });
    expect(validarMapa(mapa).ok).toBe(true);
    expect(avisos).toEqual([]);
    expect(mapa.props.map((p) => p.nome)).toEqual(['Círculo ritual', 'Vela 1', 'Vela 2']);
    expect(mapa.props.every((p) => p.camadaId === mapa.camadas[0]!.id)).toBe(true);
    expect(mapa.props[0]).toMatchObject({ w: 3, h: 3, rotacao: 0 });
    expect(mapa.props[1]).toMatchObject({ w: 0.5, h: 1 });
    expect(mapa.imagens[mapa.props[0]!.imagemId]!.arquivo).toBe('C:/p/pentagrama.png');
    for (const p of mapa.props) {
      for (let y = Math.floor(p.y - p.h / 2); y < p.y + p.h / 2; y++) {
        for (let x = Math.floor(p.x - p.w / 2); x < p.x + p.w / 2; x++) expect(base.ocupacao[y]![x]).toBe('.');
      }
    }
  });

  it('token pode ficar em cima de prop de piso, nunca em cima de obstáculo', () => {
    const sala = { nome: 'Sala', x: 1, y: 1, w: 3, h: 3 };
    const corredor = { nome: 'Corredor', x: 5, y: 1, w: 3, h: 3 };
    const base = leitura('Casa', 9, 5, [sala, corredor]);
    base.ocupacao = ['#########', '#...#...#', '#...#...#', '#...#...#', '#########'];
    const gerar = (piso: boolean) => {
      const gerarId = ids();
      return montarMapaGerado({
        nome: 'M',
        descricao: 'd',
        fundo: montarFundo([base], 'leste', gerarId),
        tokens: [{ ...zumbi, quantidade: 1, onde: 'Sala' }],
        imagens: [variacoes],
        props: [{ ...circulo, piso }],
        imagensProps: [[pentagrama]],
        aleatorio: () => 0,
        gerarId,
      });
    };
    const obstaculo = gerar(false);
    expect(obstaculo.mapa.tokens[0]!.x).toBeGreaterThan(5);
    expect(obstaculo.avisos).toEqual(['Não coube tudo em Sala: 1 de Zumbi de Sangue foram para Corredor.']);
    const piso = gerar(true);
    expect(piso.mapa.tokens[0]!.x).toBeLessThan(4);
    expect(piso.avisos).toEqual([]);
  });

  it('prop maior que o mapa fica de fora com aviso', () => {
    const gerarId = ids();
    const { mapa, avisos } = montarMapaGerado({
      nome: 'M',
      descricao: 'd',
      fundo: montarFundo([leitura('Sala', 4, 4)], 'leste', gerarId),
      tokens: [],
      imagens: [],
      props: [{ ...circulo, tamanho: 6, onde: 'qualquer' }],
      imagensProps: [[pentagrama]],
      gerarId,
    });
    expect(mapa.props).toEqual([]);
    expect(avisos).toEqual(['Sem espaço livre para 1 de Círculo ritual.']);
  });
});
