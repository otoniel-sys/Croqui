import { describe, expect, it } from 'vitest';
import { criarItens } from '../biblioteca/itens';
import { escolherImagensDeProp, tamanhoDoProp, vocabularioDeProps } from './props';

const RAIZ = 'C:/props';
const itens = (...caminhos: string[]) =>
  criarItens(
    { caminho: RAIZ, categoria: 'props' },
    caminhos.map((caminho) => ({ caminho: `${RAIZ}/${caminho}`, larguraPx: 400, alturaPx: 400 })),
  );

describe('vocabularioDeProps', () => {
  it('uma linha por pasta, sem cores nem números', () => {
    const texto = vocabularioDeProps(
      itens(
        'Símbolos e Rituais/pentagrama_vermelho.png',
        'Símbolos e Rituais/ap_cruz_azulclaro.png',
        'Luzes/Tocha_Metal.png',
        'Luzes/lampada_2.png',
      ),
    );
    expect(texto).toBe('Luzes: lampada, metal, tocha\nSímbolos e Rituais: cruz, pentagrama');
  });

  it('no máximo 15 palavras por pasta, as mais frequentes', () => {
    const nomes = Array.from({ length: 20 }, (_, i) => `Itens/coisa${String.fromCharCode(97 + i)}x.png`);
    const texto = vocabularioDeProps(itens(...nomes, 'Itens/vela_preta.png', 'Itens/vela.png'));
    const palavras = texto.replace('Itens: ', '').split(', ');
    expect(palavras).toHaveLength(15);
    expect(palavras[0]).toBe('vela');
  });

  it('imagem solta na raiz vai para "Outros"; sem props, vazio', () => {
    expect(vocabularioDeProps(itens('barril.png'))).toBe('Outros: barril');
    expect(vocabularioDeProps([])).toBe('');
  });
});

describe('escolherImagensDeProp', () => {
  const banco = itens('Símbolos e Rituais/pentagrama_vermelho.png', 'Luzes/vela.png');

  it('nome fora do vocabulário: acha pelas etiquetas', () => {
    const achadas = escolherImagensDeProp({ nome: 'Círculo ritual', etiquetas: ['pentagrama', 'sangue'] }, banco, new Set());
    expect(achadas.map((item) => item.nome)).toEqual(['pentagrama_vermelho']);
  });

  it('o nome continua valendo primeiro; sem nome nem etiqueta no banco, nada', () => {
    expect(escolherImagensDeProp({ nome: 'Vela', etiquetas: ['pentagrama'] }, banco, new Set()).map((i) => i.nome)).toEqual(['vela']);
    expect(escolherImagensDeProp({ nome: 'Altar', etiquetas: ['pedra'] }, banco, new Set())).toEqual([]);
  });
});

describe('tamanhoDoProp', () => {
  it('o lado maior é o pedido e a proporção se mantém', () => {
    expect(tamanhoDoProp({ larguraPx: 400, alturaPx: 600 }, 3)).toEqual({ w: 2, h: 3 });
    expect(tamanhoDoProp({ larguraPx: 400, alturaPx: 400 }, 2)).toEqual({ w: 2, h: 2 });
  });

  it('o lado menor nunca fica abaixo de 0,5', () => {
    expect(tamanhoDoProp({ larguraPx: 600, alturaPx: 200 }, 1)).toEqual({ w: 1, h: 0.5 });
    expect(tamanhoDoProp({ larguraPx: 0, alturaPx: 200 }, 2)).toEqual({ w: 0.5, h: 2 });
  });
});
