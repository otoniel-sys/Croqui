import { describe, expect, it } from 'vitest';
import type { JanelaCota } from '../platform/ia';
import { gastoDaSessao, nivelDe, piorJanela, quandoRenova, textoDoAviso } from './cota';

const agora = new Date(2026, 11, 21, 9, 0);
const sessao = (usado: number, renova: string | null = null): JanelaCota => ({ janela: 'sessao', usado, renova });
const semana = (usado: number, renova: string | null = null): JanelaCota => ({ janela: 'semana', usado, renova });

describe('nivelDe', () => {
  it('65 informa, 75 avisa, 90 pausa e 100 para', () => {
    expect([64.9, 65, 75, 90, 100].map(nivelDe)).toEqual(['normal', 'informa', 'aviso', 'critico', 'esgotada']);
  });
});

describe('piorJanela', () => {
  it('é a mais usada', () => {
    expect(piorJanela([sessao(20), semana(30)])).toEqual(semana(30));
    expect(piorJanela([sessao(30), semana(30)])).toEqual(sessao(30));
    expect(piorJanela([])).toBeNull();
  });
});

describe('quandoRenova', () => {
  it('entende o texto do Claude Code', () => {
    expect(quandoRenova('Dec 21, 12:50pm', agora)).toBe('12:50');
    expect(quandoRenova('Dec 22, 9am', agora)).toBe('ter 9:00');
  });

  it('vira o ano e, longe, mostra a data', () => {
    expect(quandoRenova('Jan 2, 12am', agora)).toBe('sáb 2/1 0:00');
  });

  it('entende segundos e data ISO', () => {
    expect(quandoRenova(String(new Date(2026, 11, 21, 12, 50).getTime() / 1000), agora)).toBe('12:50');
    expect(quandoRenova(new Date(2026, 11, 21, 13, 15).toISOString(), agora)).toBe('13:15');
  });

  it('texto que não entende não vira hora errada', () => {
    for (const texto of ['amanhã', 'Dec 21', 'Foo 3, 9am', '2026-99-99T00:00:00Z', null]) {
      expect(quandoRenova(texto, agora)).toBeNull();
    }
  });
});

describe('textoDoAviso', () => {
  it('diz quanto usou e quando renova', () => {
    expect(textoDoAviso('Claude', sessao(65.4, 'Dec 21, 12:50pm'), agora)).toBe(
      'Você já usou 65% da sessão do Claude. Renova às 12:50.',
    );
    expect(textoDoAviso('Claude', semana(91, 'Dec 22, 9am'), agora)).toBe(
      'Você já usou 91% da semana do Claude. Renova ter 9:00.',
    );
    expect(textoDoAviso('Gemini', semana(76), agora)).toBe('Você já usou 76% da semana do Gemini.');
  });
});

describe('gastoDaSessao', () => {
  it('é a diferença da sessão', () => {
    expect(gastoDaSessao([sessao(14), semana(30)], [sessao(20), semana(31)])).toBe(6);
  });

  it('diferença de arredondamento não é renovação', () => {
    expect(gastoDaSessao([sessao(20)], [sessao(19.6)])).toBe(0);
  });

  it('sem conta certa, não inventa número', () => {
    expect(gastoDaSessao([sessao(95)], [sessao(3)])).toBeNull();
    expect(gastoDaSessao(null, [sessao(3)])).toBeNull();
    expect(gastoDaSessao([semana(3)], [semana(4)])).toBeNull();
  });
});
