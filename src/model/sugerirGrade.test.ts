import { describe, expect, it } from 'vitest';
import { distorcao, sugerirGrade, sugerirRepeticaoTextura } from './sugerirGrade';

describe('sugerirGrade', () => {
  it('lê o tamanho escrito no nome do arquivo', () => {
    expect(sugerirGrade(3000, 2000, 'C:/mapas/Taverna 30x20.jpg')).toEqual({
      colunas: 30, linhas: 20, origem: 'nome',
    });
    expect(sugerirGrade(3000, 2000, 'Taverna_30×20_noite.webp')).toMatchObject({ colunas: 30, linhas: 20 });
  });

  it('inverte o tamanho do nome se a imagem estiver deitada', () => {
    expect(sugerirGrade(3000, 2000, 'cripta_20x30.png')).toEqual({ colunas: 30, linhas: 20, origem: 'nome' });
  });

  it('ignora no nome resoluções em pixels e tamanhos que não batem com a imagem', () => {
    expect(sugerirGrade(1920, 1080, 'Taverna_1920x1080.png').origem).not.toBe('nome');
    expect(sugerirGrade(3000, 2000, 'Mapa 10x10.png')).toEqual({ colunas: 30, linhas: 20, origem: 'pixels' });
  });

  it('procura um tamanho de quadrado comum que divida a imagem certinho', () => {
    expect(sugerirGrade(2800, 2100, 'porao.png')).toEqual({ colunas: 20, linhas: 15, origem: 'pixels' });
    expect(sugerirGrade(3000, 2000, 'porao.png')).toEqual({ colunas: 30, linhas: 20, origem: 'pixels' });
  });

  it('sem pista nenhuma, estima com 140 px por quadrado', () => {
    expect(sugerirGrade(1920, 1080, 'Taverna_1920x1080.png')).toEqual({
      colunas: 14, linhas: 8, origem: 'estimativa',
    });
  });

  it('nunca passa de 100 quadrados nem fica abaixo de 1', () => {
    const larga = sugerirGrade(30001, 1401, 'faixa.png');
    expect(larga.colunas).toBe(100);
    expect(larga.linhas).toBe(5);
    expect(sugerirGrade(10, 10, 'mini.png')).toMatchObject({ colunas: 1, linhas: 1 });
  });
});

describe('distorcao', () => {
  it('é zero quando a proporção bate', () => {
    expect(distorcao(3000, 2000, 30, 20)).toBe(0);
  });

  it('mede quanto a imagem vai esticar', () => {
    expect(distorcao(3000, 2000, 30, 30)).toBeCloseTo(0.5);
    expect(distorcao(2000, 3000, 30, 30)).toBeCloseTo(0.5);
  });
});

describe('sugerirRepeticaoTextura', () => {
  it('usa o tamanho da imagem em quadrados de 140 px, no mínimo 1', () => {
    expect(sugerirRepeticaoTextura(512)).toBe(4);
    expect(sugerirRepeticaoTextura(140)).toBe(1);
    expect(sugerirRepeticaoTextura(40)).toBe(1);
  });
});
