/** Guia dos modelos da assinatura. Os textos vêm das leituras medidas na Igreja 13x26 (dezembro de 2026). */
import type { Provedor } from '../platform/ia';

export type InfoModelo = {
  id: string;
  nome: string;
  paraQue: string;
  vantagem: string;
  desvantagem: string;
  /** Por local. */
  tempo: string;
  gasto: 'baixo' | 'médio' | 'alto';
};

/** O primeiro de cada lista é o padrão. */
export const MODELOS_ASSINATURA: Record<'claude' | 'gemini', readonly InfoModelo[]> = {
  claude: [
    {
      id: 'opus',
      nome: 'Opus',
      paraQue: 'Ler o banco com o melhor resultado',
      vantagem: 'Foi o mais fiel de todos nos testes',
      desvantagem: 'Gasta mais cota',
      tempo: 'cerca de 20 s',
      gasto: 'alto',
    },
    {
      id: 'sonnet',
      nome: 'Sonnet',
      paraQue: 'Ler o banco gastando menos',
      vantagem: 'Quase tão fiel quanto o Opus',
      desvantagem: 'Erra um pouco mais nos móveis',
      tempo: 'cerca de 25 s',
      gasto: 'médio',
    },
    {
      id: 'haiku',
      nome: 'Haiku',
      paraQue: 'Quando a cota está curta',
      vantagem: 'Gasta cerca de 8 vezes menos que o Opus',
      desvantagem: 'Mais lento, e erra mais nos cantos',
      tempo: 'cerca de 55 s',
      gasto: 'baixo',
    },
  ],
  gemini: [
    {
      id: 'gemini-helium-low',
      nome: 'Helium (Low)',
      paraQue: 'Ler muitos locais',
      vantagem: 'Gasta pouco',
      desvantagem: 'Erra móveis e detalhes',
      tempo: 'cerca de 55 s',
      gasto: 'baixo',
    },
    {
      id: 'gemini-4-carbon-low',
      nome: 'Carbon (Low)',
      paraQue: 'Alternativa ao Helium',
      vantagem: 'Acerta mais os bancos e as fileiras de móveis',
      desvantagem: 'Pode marcar parede desenhada como chão',
      tempo: 'cerca de 1 min',
      gasto: 'baixo',
    },
    {
      id: 'gemini-4-neon-medium',
      nome: 'Neon (Medium)',
      paraQue: 'Poucos locais difíceis',
      vantagem: 'Bem mais fiel que o Helium',
      desvantagem: 'Lento, e gasta bem mais',
      tempo: 'cerca de 2 min',
      gasto: 'médio',
    },
    {
      id: 'gemini-4-neon-xhigh',
      nome: 'Neon (XHigh)',
      paraQue: 'Um local difícil por vez',
      vantagem: 'O mais fiel do Gemini, perto do Opus',
      desvantagem: 'Muito lento: o banco inteiro levaria mais de 5 horas',
      tempo: 'cerca de 6 min e meio',
      gasto: 'alto',
    },
    {
      id: 'claude-sonnet-5-5-medium',
      nome: 'Claude Sonnet pelo Antigravity',
      paraQue: 'Reserva, quando a cota do Claude acabar',
      vantagem: 'Usa outra cota, a da assinatura do Google',
      desvantagem: 'Cabem só uns 20 locais a cada 5 horas',
      tempo: 'cerca de 1 min',
      gasto: 'alto',
    },
  ],
};

export function modelosDaAssinatura(provedor: Provedor): readonly InfoModelo[] {
  return provedor === 'openai' ? [] : MODELOS_ASSINATURA[provedor];
}

export function infoModelo(provedor: Provedor, id: string): InfoModelo | null {
  return modelosDaAssinatura(provedor).find((modelo) => modelo.id === id) ?? null;
}
