import { describe, expect, it } from 'vitest';
import {
  ZOOM_MAX,
  ZOOM_MIN,
  enquadrar,
  fatorDaRoda,
  quadradoSob,
  telaParaMapa,
  zoomNoPonto,
} from './camera';

describe('telaParaMapa', () => {
  it('desfaz o deslocamento e o zoom da câmera', () => {
    expect(telaParaMapa({ x: 100, y: 50, zoom: 2 }, { x: 300, y: 250 })).toEqual({ x: 100, y: 100 });
  });
});

describe('zoomNoPonto', () => {
  it('o ponto embaixo do mouse continua no mesmo lugar do mapa', () => {
    const camera = { x: 10, y: 20, zoom: 1 };
    const mouse = { x: 200, y: 100 };
    const nova = zoomNoPonto(camera, 2.5, mouse);
    expect(nova.zoom).toBe(2.5);
    const antes = telaParaMapa(camera, mouse);
    const depois = telaParaMapa(nova, mouse);
    expect(depois.x).toBeCloseTo(antes.x);
    expect(depois.y).toBeCloseTo(antes.y);
  });

  it(`limita o zoom entre ${ZOOM_MIN} e ${ZOOM_MAX}`, () => {
    const camera = { x: 0, y: 0, zoom: 1 };
    expect(zoomNoPonto(camera, 1000, { x: 0, y: 0 }).zoom).toBe(ZOOM_MAX);
    expect(zoomNoPonto(camera, 0, { x: 0, y: 0 }).zoom).toBe(ZOOM_MIN);
  });
});

describe('fatorDaRoda', () => {
  it('rolar para cima aproxima e para baixo afasta, na mesma medida', () => {
    expect(fatorDaRoda(-100)).toBeGreaterThan(1);
    expect(fatorDaRoda(100)).toBeLessThan(1);
    expect(fatorDaRoda(100) * fatorDaRoda(-100)).toBeCloseTo(1);
  });
});

describe('enquadrar', () => {
  it('mostra o mapa inteiro, centralizado, com margem', () => {
    const camera = enquadrar({ largura: 1400, altura: 700 }, { largura: 800, altura: 600 }, 50);
    expect(camera).toEqual({ x: 50, y: 125, zoom: 0.5 });
  });

  it('usa o lado que limita mais', () => {
    const camera = enquadrar({ largura: 700, altura: 1400 }, { largura: 800, altura: 600 }, 50);
    expect(camera.zoom).toBeCloseTo(500 / 1400);
  });

  it('não passa dos limites de zoom, nem com tela minúscula', () => {
    expect(enquadrar({ largura: 140, altura: 140 }, { largura: 4000, altura: 4000 }, 0).zoom).toBe(ZOOM_MAX);
    expect(enquadrar({ largura: 1400, altura: 1400 }, { largura: 0, altura: 0 }, 32).zoom).toBe(ZOOM_MIN);
  });
});

describe('quadradoSob', () => {
  const grid = { colunas: 10, linhas: 8, pxPorQuadrado: 140 };

  it('diz a coluna e a linha, contando do zero', () => {
    expect(quadradoSob({ x: 150, y: 10 }, grid)).toEqual({ coluna: 1, linha: 0 });
    expect(quadradoSob({ x: 1399, y: 1119 }, grid)).toEqual({ coluna: 9, linha: 7 });
  });

  it('fora do mapa não tem quadrado', () => {
    expect(quadradoSob({ x: -1, y: 10 }, grid)).toBeNull();
    expect(quadradoSob({ x: 1400, y: 10 }, grid)).toBeNull();
    expect(quadradoSob({ x: 10, y: 1120 }, grid)).toBeNull();
  });
});
