import { describe, expect, it } from 'vitest';
import { MODELOS_ASSINATURA, infoModelo } from './modelos';

describe('guia de modelos', () => {
  it('o primeiro de cada lista é o padrão', () => {
    expect(MODELOS_ASSINATURA.claude.map((modelo) => modelo.id)).toEqual(['opus', 'sonnet', 'haiku']);
    expect(MODELOS_ASSINATURA.gemini[0]?.id).toBe('gemini-helium-low');
  });

  it('todo modelo tem id único e a explicação completa', () => {
    const todos = [...MODELOS_ASSINATURA.claude, ...MODELOS_ASSINATURA.gemini];
    expect(new Set(todos.map((modelo) => modelo.id)).size).toBe(todos.length);
    for (const modelo of todos) for (const texto of Object.values(modelo)) expect(texto.trim()).not.toBe('');
  });

  it('acha pelo provedor e pelo id', () => {
    expect(infoModelo('claude', 'opus')?.nome).toBe('Opus');
    expect(infoModelo('claude', 'gemini-helium-low')).toBeNull();
    expect(infoModelo('openai', 'opus')).toBeNull();
  });
});
