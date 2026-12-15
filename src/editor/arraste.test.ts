import { describe, expect, it } from 'vitest';
import { TIPO_ARRASTE, lerArraste, type ArrasteImagem } from './arraste';

/** O suficiente de um DataTransfer para o teste (o Vitest roda sem navegador). */
function dados(tipo: string, texto: string): DataTransfer {
  return { getData: (pedido: string) => (pedido === tipo ? texto : '') } as unknown as DataTransfer;
}

const zumbi: ArrasteImagem = {
  arquivo: 'C:/Tokens/Criaturas/Zumbi.png',
  larguraPx: 256,
  alturaPx: 256,
  categoria: 'tokens',
  etiquetas: ['criaturas', 'zumbi'],
};

describe('lerArraste', () => {
  it('lê uma imagem arrastada da biblioteca', () => {
    expect(lerArraste(dados(TIPO_ARRASTE, JSON.stringify(zumbi)))).toEqual({ tipo: 'ok', imagem: zumbi });
  });

  it('outro tipo de arraste (texto, arquivo de fora) é ausente', () => {
    expect(lerArraste(dados('text/plain', JSON.stringify(zumbi)))).toEqual({ tipo: 'ausente' });
  });

  it.each([
    ['texto que não é JSON', 'não é json'],
    ['JSON sem os campos', JSON.stringify({ arquivo: 'a.png' })],
    ['categoria mapas', JSON.stringify({ ...zumbi, categoria: 'mapas' })],
    ['largura zero', JSON.stringify({ ...zumbi, larguraPx: 0 })],
  ])('com o tipo do Croqui, %s é inválido', (_caso, texto) => {
    expect(lerArraste(dados(TIPO_ARRASTE, texto)).tipo).toBe('invalido');
  });
});
