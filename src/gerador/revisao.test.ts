import { describe, expect, it } from 'vitest';
import { pintar, pintarLinha, quadradoNoPonto } from './revisao';

describe('pintar', () => {
  it('troca só o quadrado pedido', () => {
    const ocupacao = ['....', '.#..', '....'];
    expect(pintar(ocupacao, 2, 1, '#')).toEqual(['....', '.##.', '....']);
    expect(pintar(ocupacao, 1, 1, '.')).toEqual(['....', '....', '....']);
    expect(ocupacao).toEqual(['....', '.#..', '....']);
  });

  it('fora da grade não muda nada', () => {
    const ocupacao = ['..', '..'];
    expect(pintar(ocupacao, 2, 0, '#')).toBe(ocupacao);
    expect(pintar(ocupacao, 0, -1, '#')).toBe(ocupacao);
    expect(pintar(ocupacao, 0.5, 0, '#')).toBe(ocupacao);
  });

  it('o mesmo valor devolve a mesma lista, sem passo novo', () => {
    const ocupacao = ['.#'];
    expect(pintar(ocupacao, 1, 0, '#')).toBe(ocupacao);
  });
});

describe('pintarLinha', () => {
  it('pinta todos os quadrados entre dois pontos, sem pular', () => {
    expect(pintarLinha(['....', '....'], { coluna: 0, linha: 0 }, { coluna: 3, linha: 1 }, '#')).toEqual(['##..', '..##']);
    expect(pintarLinha(['.', '.', '.'], { coluna: 0, linha: 2 }, { coluna: 0, linha: 0 }, '#')).toEqual(['#', '#', '#']);
  });

  it('um ponto só pinta um quadrado', () => {
    expect(pintarLinha(['..'], { coluna: 1, linha: 0 }, { coluna: 1, linha: 0 }, '#')).toEqual(['.#']);
  });
});

describe('quadradoNoPonto', () => {
  it('acha a coluna e a linha do ponto', () => {
    expect(quadradoNoPonto(150, 30, 100, 4, 3)).toEqual({ coluna: 1, linha: 0 });
    expect(quadradoNoPonto(0, 0, 100, 4, 3)).toEqual({ coluna: 0, linha: 0 });
    expect(quadradoNoPonto(399.9, 299.9, 100, 4, 3)).toEqual({ coluna: 3, linha: 2 });
  });

  it('fora da grade é null', () => {
    expect(quadradoNoPonto(400, 10, 100, 4, 3)).toBeNull();
    expect(quadradoNoPonto(-1, 10, 100, 4, 3)).toBeNull();
    expect(quadradoNoPonto(10, 300, 100, 4, 3)).toBeNull();
  });
});
