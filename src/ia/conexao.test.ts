import { describe, expect, it } from 'vitest';
import { comModelo, conexaoDe, modeloEmUso, modeloParaGerar } from './conexao';

describe('conexaoDe', () => {
  it('quem já usava a chave continua na chave', () => {
    const ia = { provedor: 'gemini' as const, modelos: { gemini: 'gemini-3.8-flash' } };
    expect(conexaoDe(ia, 'gemini')).toBe('api');
    expect(modeloEmUso(ia, 'gemini')).toBe('gemini-3.8-flash');
  });

  it('quem nunca escolheu começa na assinatura', () => {
    expect(conexaoDe({ provedor: null, modelos: {} }, 'claude')).toBe('assinatura');
    expect(conexaoDe({ provedor: null, modelos: {} }, 'gemini')).toBe('assinatura');
  });

  it('a escolha do usuário vale mais', () => {
    const ia = { provedor: null, modelos: { claude: 'x' }, conexoes: { claude: 'assinatura' as const } };
    expect(conexaoDe(ia, 'claude')).toBe('assinatura');
  });

  it('o GPT é sempre pela chave', () => {
    expect(conexaoDe({ provedor: null, modelos: {}, conexoes: { openai: 'assinatura' } }, 'openai')).toBe('api');
  });
});

describe('modeloEmUso', () => {
  it('usa o padrão da conexão', () => {
    expect(modeloEmUso({ provedor: 'claude', modelos: {} }, 'claude')).toBe('opus');
    expect(modeloEmUso({ provedor: 'claude', modelos: {}, conexoes: { claude: 'api' } }, 'claude')).toBe(
      'claude-haiku-5-5',
    );
    expect(modeloEmUso({ provedor: 'openai', modelos: {} }, 'openai')).toBeNull();
  });
});

describe('comModelo', () => {
  it('grava no mapa da conexão atual', () => {
    const vazia = { provedor: 'claude' as const, modelos: {} };
    expect(comModelo(vazia, 'claude', 'haiku')).toEqual({ ...vazia, modelosAssinatura: { claude: 'haiku' } });
    const api = { ...vazia, conexoes: { claude: 'api' as const }, modelosAssinatura: { claude: 'sonnet' } };
    expect(comModelo(api, 'claude', 'claude-opus-5-5')).toEqual({ ...api, modelos: { claude: 'claude-opus-5-5' } });
  });
});

describe('modeloParaGerar', () => {
  it('pela assinatura usa um modelo mais leve que o da leitura', () => {
    expect(modeloParaGerar({ provedor: 'claude', modelos: {}, modelosAssinatura: { claude: 'opus' } }, 'claude')).toBe('sonnet');
    expect(modeloParaGerar({ provedor: 'gemini', modelos: {} }, 'gemini')).toBe('gemini-helium-low');
  });

  it('a escolha para gerar vale mais', () => {
    expect(modeloParaGerar({ provedor: 'claude', modelos: {}, modelosGerar: { claude: 'haiku' } }, 'claude')).toBe('haiku');
  });

  it('pela chave usa o modelo da chave', () => {
    const ia = { provedor: 'claude' as const, modelos: { claude: 'claude-opus-5-5' }, modelosGerar: { claude: 'haiku' } };
    expect(modeloParaGerar(ia, 'claude')).toBe('claude-opus-5-5');
    expect(modeloParaGerar({ provedor: 'openai', modelos: {} }, 'openai')).toBeNull();
  });
});
