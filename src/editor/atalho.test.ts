import { describe, expect, it } from 'vitest';
import { combinaAtalho, type Tecla } from './atalho';

const tecla = (key: string, mods: Partial<Tecla> = {}): Tecla => ({
  key,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe('combinaAtalho', () => {
  it('reconhece tecla simples sem diferenciar maiúsculas', () => {
    expect(combinaAtalho(tecla('v'), 'V')).toBe(true);
    expect(combinaAtalho(tecla('V'), 'V')).toBe(true);
  });

  it('exige exatamente os modificadores pedidos', () => {
    expect(combinaAtalho(tecla('s', { ctrlKey: true }), 'Ctrl+S')).toBe(true);
    expect(combinaAtalho(tecla('S', { ctrlKey: true, shiftKey: true }), 'Ctrl+S')).toBe(false);
    expect(combinaAtalho(tecla('S', { ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+S')).toBe(true);
    expect(combinaAtalho(tecla('r', { altKey: true }), 'R')).toBe(false);
  });

  it('traduz Del para a tecla Delete', () => {
    expect(combinaAtalho(tecla('Delete'), 'Del')).toBe(true);
  });

  it('aceita colchetes e números', () => {
    expect(combinaAtalho(tecla('['), '[')).toBe(true);
    expect(combinaAtalho(tecla('0', { ctrlKey: true }), 'Ctrl+0')).toBe(true);
  });
});

describe('apelido Esc', () => {
  it('"Esc" combina com a tecla Escape', () => {
    expect(combinaAtalho({ key: 'Escape', ctrlKey: false, shiftKey: false, altKey: false }, 'Esc')).toBe(true);
  });
});
