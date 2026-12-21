import { describe, expect, it } from 'vitest';
import { recusaDoLogin } from './programas';

describe('recusaDoLogin', () => {
  it('login do plano pode ler', () => {
    expect(recusaDoLogin('claude', 'pronto', false)).toBeNull();
  });

  it('login desconhecido só lê com o OK do usuário', () => {
    expect(recusaDoLogin('claude', 'desconhecido', false)).toMatch(/Não deu para confirmar/);
    expect(recusaDoLogin('claude', 'desconhecido', true)).toBeNull();
  });

  it('login de API nunca lê, nem com o OK', () => {
    expect(recusaDoLogin('claude', 'loginApi', true)).toMatch(/cobrada à parte/);
    expect(recusaDoLogin('gemini', 'semLogin', true)).toMatch(/^O Antigravity está sem login/);
    expect(recusaDoLogin('gemini', 'naoEncontrado', true)).toMatch(/^O Antigravity não foi encontrado/);
  });
});
