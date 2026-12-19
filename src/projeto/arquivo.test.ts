import { describe, expect, it } from 'vitest';
import {
  garantirExtensao,
  nomeDeArquivoSeguro,
  nomeDoMapa,
  resumirErros,
  textoFaltando,
  tituloDaJanela,
} from './arquivo';

describe('garantirExtensao', () => {
  it('acrescenta .mapa.json quando falta', () => {
    expect(garantirExtensao('a/Mansao')).toBe('a/Mansao.mapa.json');
  });

  it('troca .json por .mapa.json', () => {
    expect(garantirExtensao('a/Mansao.json')).toBe('a/Mansao.mapa.json');
  });

  it('mantém quem já termina em .mapa.json, com qualquer caixa', () => {
    expect(garantirExtensao('a/Mansao.mapa.json')).toBe('a/Mansao.mapa.json');
    expect(garantirExtensao('a/Mansao.MAPA.JSON')).toBe('a/Mansao.MAPA.JSON');
  });
});

describe('nomeDoMapa', () => {
  it('tira a pasta e a extensão', () => {
    expect(nomeDoMapa('C:/Mapas/Mansão velha.mapa.json')).toBe('Mansão velha');
    expect(nomeDoMapa('C:\\Mapas\\Casa.json')).toBe('Casa');
  });
});

describe('nomeDeArquivoSeguro', () => {
  it('tira caracteres que o Windows não aceita', () => {
    expect(nomeDeArquivoSeguro('Porão: 1/2?')).toBe('Porão 12');
  });

  it('nome vazio vira Mapa sem nome', () => {
    expect(nomeDeArquivoSeguro('  ')).toBe('Mapa sem nome');
    expect(nomeDeArquivoSeguro('???')).toBe('Mapa sem nome');
  });
});

describe('resumirErros', () => {
  it('mostra no máximo 3 e conta o resto', () => {
    const texto = resumirErros(['a', 'b', 'c', 'd', 'e']);
    expect(texto).toContain('a');
    expect(texto).toContain('c');
    expect(texto).not.toContain('d');
    expect(texto.endsWith('e mais 2')).toBe(true);
  });

  it('com poucos erros, mostra todos', () => {
    expect(resumirErros(['a', 'b'])).toBe('a; b');
  });
});

describe('textoFaltando', () => {
  it('uma imagem, no singular', () => {
    expect(textoFaltando(['C:/x/barril.png'])).toBe('1 imagem não foi encontrada: barril.png');
  });

  it('várias imagens, com no máximo 3 nomes', () => {
    const caminhos = ['a/1.png', 'a/2.png', 'a/3.png', 'a/4.png', 'a/5.png'];
    expect(textoFaltando(caminhos)).toBe('5 imagens não foram encontradas: 1.png, 2.png, 3.png e mais 2');
  });
});

describe('tituloDaJanela', () => {
  it('mostra o nome do mapa e marca alterações com •', () => {
    expect(tituloDaJanela('Mansão', false)).toBe('Mansão — Croqui');
    expect(tituloDaJanela('Mansão', true)).toBe('Mansão • — Croqui');
  });

  it('sem mapa aberto, só Croqui', () => {
    expect(tituloDaJanela(null, false)).toBe('Croqui');
  });
});
