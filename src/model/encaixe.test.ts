import { describe, expect, it } from 'vitest';
import { encaixar, encaixarEixo, normalizarRotacao } from './encaixe';

describe('encaixarEixo', () => {
  it('tamanho 1: centro fica no meio de um quadrado', () => {
    expect(encaixarEixo(3.3, 1)).toBe(3.5);
    expect(encaixarEixo(3.9, 1)).toBe(3.5);
    expect(encaixarEixo(4.1, 1)).toBe(4.5);
  });

  it('tamanho 2: centro fica numa linha da grade', () => {
    expect(encaixarEixo(3.3, 2)).toBe(3);
    expect(encaixarEixo(3.6, 2)).toBe(4);
  });

  it('tamanho 1,5 ocupa 2 quadrados', () => {
    expect(encaixarEixo(3.3, 1.5)).toBe(3);
    expect(encaixarEixo(3.6, 1.5)).toBe(4);
  });

  it('tamanho menor que 1 ocupa 1 quadrado', () => {
    expect(encaixarEixo(3.3, 0.4)).toBe(3.5);
  });

  it('funciona perto da borda e fora do mapa', () => {
    expect(encaixarEixo(0.2, 1)).toBe(0.5);
    expect(encaixarEixo(-0.7, 1)).toBe(-0.5);
  });
});

describe('encaixar', () => {
  const mesa = { x: 3.3, y: 3.3, w: 2, h: 1 };

  it('sem rotação usa w no eixo x e h no eixo y', () => {
    expect(encaixar({ ...mesa, rotacao: 0 })).toEqual({ x: 3, y: 3.5 });
    expect(encaixar({ ...mesa, rotacao: 180 })).toEqual({ x: 3, y: 3.5 });
  });

  it('com rotação de 90° ou 270° troca w e h', () => {
    expect(encaixar({ ...mesa, rotacao: 90 })).toEqual({ x: 3.5, y: 3 });
    expect(encaixar({ ...mesa, rotacao: 270 })).toEqual({ x: 3.5, y: 3 });
  });

  it('usa a rotação reta mais próxima', () => {
    expect(encaixar({ ...mesa, rotacao: 80 })).toEqual({ x: 3.5, y: 3 });
    expect(encaixar({ ...mesa, rotacao: 30 })).toEqual({ x: 3, y: 3.5 });
    expect(encaixar({ ...mesa, rotacao: 300 })).toEqual({ x: 3.5, y: 3 });
  });
});

describe('normalizarRotacao', () => {
  it('deixa entre 0 e menos de 360', () => {
    expect(normalizarRotacao(0)).toBe(0);
    expect(normalizarRotacao(90)).toBe(90);
    expect(normalizarRotacao(360)).toBe(0);
    expect(normalizarRotacao(450)).toBe(90);
    expect(normalizarRotacao(-90)).toBe(270);
    expect(normalizarRotacao(-360)).toBe(0);
  });
});
