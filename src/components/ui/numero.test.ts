import { describe, expect, it } from 'vitest';
import { interpretarNumero } from './numero';

describe('interpretarNumero', () => {
  it('aceita vírgula e ponto como separador decimal', () => {
    expect(interpretarNumero('1,5', {})).toBe(1.5);
    expect(interpretarNumero(' 1.5 ', {})).toBe(1.5);
  });

  it('respeita mínimo e máximo', () => {
    expect(interpretarNumero('0', { min: 1 })).toBe(1);
    expect(interpretarNumero('500', { max: 100 })).toBe(100);
  });

  it('arredonda quando só aceita inteiros', () => {
    expect(interpretarNumero('20,6', { inteiro: true })).toBe(21);
  });

  it('devolve null para texto vazio ou inválido', () => {
    expect(interpretarNumero('', {})).toBeNull();
    expect(interpretarNumero('abc', {})).toBeNull();
    expect(interpretarNumero('1e999', {})).toBeNull();
  });
});
