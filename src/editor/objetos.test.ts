import { describe, expect, it } from 'vitest';
import { mapaDeExemplo } from '../model/mapaDeExemplo';
import { atualizarCamada, atualizarObjetos, moverCamada } from '../model/operacoes';
import {
  camadaAtivaValida,
  nomeDaNovaCamada,
  clicarObjeto,
  deslocamentoDoArraste,
  girarMantendoEncaixe,
  mudancaDaTransformacao,
  propsEmOrdem,
  selecaoValida,
  selecionaveis,
} from './objetos';

describe('selecionaveis', () => {
  it('tokens e props de camadas visíveis e destravadas; a névoa fica de fora', () => {
    expect([...selecionaveis(mapaDeExemplo())].sort()).toEqual(['p1', 'p2', 'p3', 't1', 't2']);
  });

  it('camada travada ou oculta tira os props dela', () => {
    const travada = atualizarCamada(mapaDeExemplo(), 'c1', { travada: true });
    expect([...selecionaveis(travada)].sort()).toEqual(['p2', 't1', 't2']);
    const oculta = atualizarCamada(mapaDeExemplo(), 'c2', { visivel: false });
    expect([...selecionaveis(oculta)].sort()).toEqual(['p1', 'p3', 't1', 't2']);
  });
});

describe('selecaoValida', () => {
  it('tira ids que não existem mais, mantendo a ordem', () => {
    expect(selecaoValida(mapaDeExemplo(), ['x', 't1', 'p1'])).toEqual(['t1', 'p1']);
  });
});

describe('clicarObjeto', () => {
  it('sem Shift: mantém o grupo se o objeto já está nele; senão, só ele', () => {
    expect(clicarObjeto(['a', 'b'], 'a', false)).toEqual(['a', 'b']);
    expect(clicarObjeto(['a'], 'c', false)).toEqual(['c']);
  });

  it('com Shift: liga e desliga', () => {
    expect(clicarObjeto(['a', 'b'], 'a', true)).toEqual(['b']);
    expect(clicarObjeto(['a'], 'c', true)).toEqual(['a', 'c']);
  });
});

describe('deslocamentoDoArraste', () => {
  const barril = { x: 1.5, y: 1.5, w: 1, h: 1, rotacao: 0 };

  it('com encaixe, anda quadrados inteiros', () => {
    expect(deslocamentoDoArraste(barril, { x: 3.2, y: 1.4 }, true)).toEqual({ dx: 2, dy: 0 });
  });

  it('sem encaixe, anda o que o mouse andou', () => {
    const { dx, dy } = deslocamentoDoArraste(barril, { x: 3.2, y: 1.4 }, false);
    expect(dx).toBeCloseTo(1.7);
    expect(dy).toBeCloseTo(-0.1);
  });
});

describe('mudancaDaTransformacao', () => {
  it('escala vira tamanho, posição em px vira quadrados e a rotação fica de 0 a 360', () => {
    const mesa = { x: 4, y: 3.5, w: 2, h: 1, rotacao: 0 };
    const no = { x: 560, y: 490, rotacao: -90, escalaX: 1.5, escalaY: 2 };
    expect(mudancaDaTransformacao(mesa, no, 140, false)).toEqual({ x: 4, y: 3.5, w: 3, h: 2, rotacao: 270 });
  });
});

describe('propsEmOrdem', () => {
  const ids = (lista: { id: string }[]) => lista.map((p) => p.id);

  it('camadas de baixo para cima, e a ordem da lista dentro de cada camada', () => {
    expect(ids(propsEmOrdem(mapaDeExemplo()))).toEqual(['p1', 'p3', 'p2']);
  });

  it('segue a ordem das camadas e esconde as ocultas', () => {
    expect(ids(propsEmOrdem(moverCamada(mapaDeExemplo(), 'c1', 1)))).toEqual(['p2', 'p1', 'p3']);
    expect(ids(propsEmOrdem(atualizarCamada(mapaDeExemplo(), 'c2', { visivel: false })))).toEqual(['p1', 'p3']);
  });
});

describe('camadaAtivaValida', () => {
  it('a camada pedida, ou a de cima se ela não existe', () => {
    expect(camadaAtivaValida(mapaDeExemplo(), 'c1')).toBe('c1');
    expect(camadaAtivaValida(mapaDeExemplo(), 'zz')).toBe('c2');
    expect(camadaAtivaValida(mapaDeExemplo(), null)).toBe('c2');
  });
});

describe('nomeDaNovaCamada', () => {
  it('"Camada N" com N = quantidade + 1, pulando nomes que já existem', () => {
    expect(nomeDaNovaCamada(mapaDeExemplo())).toBe('Camada 3');
    const comCamada3 = atualizarCamada(mapaDeExemplo(), 'c1', { nome: 'Camada 3' });
    expect(nomeDaNovaCamada(comCamada3)).toBe('Camada 4');
  });
});

describe('girarMantendoEncaixe', () => {
  const mesa = (m: ReturnType<typeof mapaDeExemplo>) => m.props.find((p) => p.id === 'p2');

  it('um 2×1 encaixado continua encaixado depois de girar 90°', () => {
    expect(mesa(girarMantendoEncaixe(mapaDeExemplo(), ['p2'], 90))).toMatchObject({ rotacao: 90, x: 4.5, y: 4 });
  });

  it('girar e desgirar devolve o objeto ao mesmo lugar', () => {
    const ida = girarMantendoEncaixe(mapaDeExemplo(), ['p2'], 90);
    expect(mesa(girarMantendoEncaixe(ida, ['p2'], -90))).toMatchObject({ rotacao: 0, x: 4, y: 3.5 });
  });

  it('quatro giros de 90° voltam ao início', () => {
    let mapa = mapaDeExemplo();
    for (let i = 0; i < 4; i++) mapa = girarMantendoEncaixe(mapa, ['p2'], 90);
    expect(mesa(mapa)).toMatchObject({ rotacao: 0, x: 4, y: 3.5 });
  });

  it('um objeto fora da grade (solto com Alt) só gira', () => {
    const solto = atualizarObjetos(mapaDeExemplo(), { p2: { x: 4.2, y: 3.3 } });
    expect(mesa(girarMantendoEncaixe(solto, ['p2'], 90))).toMatchObject({ rotacao: 90, x: 4.2, y: 3.3 });
  });

  it('1×1 não sai do lugar, e quem não está na seleção não muda', () => {
    const girado = girarMantendoEncaixe(mapaDeExemplo(), ['t1'], 90);
    expect(girado.tokens.find((t) => t.id === 't1')).toMatchObject({ rotacao: 90, x: 5.5, y: 5.5 });
    expect(mesa(girado)).toMatchObject({ rotacao: 0, x: 4, y: 3.5 });
  });
});

describe('mudancaDaTransformacao com encaixe', () => {
  it('usa a rotação nova: um 2×1 a 90° troca os eixos', () => {
    const mesa = { x: 4, y: 3.5, w: 2, h: 1, rotacao: 0 };
    const no = { x: 4 * 140, y: 3.5 * 140, rotacao: 90, escalaX: 1, escalaY: 1 };
    expect(mudancaDaTransformacao(mesa, no, 140, true)).toMatchObject({ x: 4.5, y: 4, rotacao: 90 });
  });

  it('redimensionar para 1,5 encaixa como 2 quadrados', () => {
    const barril = { x: 1.5, y: 1.5, w: 1, h: 1, rotacao: 0 };
    const no = { x: 1.6 * 140, y: 1.6 * 140, rotacao: 0, escalaX: 1.5, escalaY: 1.5 };
    expect(mudancaDaTransformacao(barril, no, 140, true)).toMatchObject({ w: 1.5, h: 1.5, x: 2, y: 2 });
  });
});

describe('deslocamentoDoArraste com objeto girado', () => {
  it('a rotação chega ao encaixe: 2×1 de lado tem x no meio do quadrado e y na linha', () => {
    expect(deslocamentoDoArraste({ x: 4.5, y: 4, w: 2, h: 1, rotacao: 90 }, { x: 6.3, y: 4.2 }, true)).toEqual({
      dx: 2,
      dy: 0,
    });
  });
});
