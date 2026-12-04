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
    expect(lerArraste(dados(TIPO_ARRASTE, JSON.stringify(zumbi)))).toEqual(zumbi);
  });

  it('texto qualquer, JSON sem os campos ou outro tipo de arraste dão null', () => {
    expect(lerArraste(dados(TIPO_ARRASTE, 'não é json'))).toBeNull();
    expect(lerArraste(dados(TIPO_ARRASTE, JSON.stringify({ arquivo: 'a.png' })))).toBeNull();
    expect(lerArraste(dados(TIPO_ARRASTE, JSON.stringify({ ...zumbi, categoria: 'mapas' })))).toBeNull();
    expect(lerArraste(dados('text/plain', JSON.stringify(zumbi)))).toBeNull();
  });
});
