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
    expect(sugerirGrade(3000, 2000, 'Mapa 10x10.png')).toEqual({
      colunas: 30, linhas: 20, origem: 'pixels', nomeRecusado: { colunas: 10, linhas: 10 },
    });
  });

  describe('tamanho do nome que não serve para a imagem', () => {
    it('avisa qual tamanho do nome foi recusado', () => {
      expect(sugerirGrade(1500, 1800, 'C:/m/Igreja 13x26 - Porão/porao.jpg')).toMatchObject({
        origem: 'pixels',
        nomeRecusado: { colunas: 13, linhas: 26 },
      });
    });

    it('sem recusa quando o nome serve', () => {
      expect(sugerirGrade(1820, 3640, 'C:/m/Igreja 13x26/igreja.jpg')).toEqual({ colunas: 13, linhas: 26, origem: 'nome' });
    });

    it('sem recusa quando não há tamanho no nome', () => {
      expect(sugerirGrade(1500, 1800, 'C:/m/Porão/porao.jpg')).not.toHaveProperty('nomeRecusado');
    });
  });

  describe('pelo nome da pasta', () => {
    const B = 'C:/Croqui/mapas/battlemaps';

    it('lê a grade do nome da pasta quando o arquivo não tem', () => {
      // Base da Ordem 36x22: 8000 × 4980 px, ~222 px por quadrado
      expect(sugerirGrade(8000, 4980, `${B}/Base da Ordem 36x22/GL_BaseOrdem_Outono.jpg`)).toEqual({
        colunas: 36, linhas: 22, origem: 'nome',
      });
    });

    it('pasta com a grade invertida também vale (imagem deitada)', () => {
      // Casa Dupla 14x18: a imagem é 4454 × 3435, então são 18 colunas e 14 linhas
      expect(sugerirGrade(4454, 3435, `${B}/Casa Dupla 14x18/G_InteriorCasaDupla_Noite.jpg`)).toEqual({
        colunas: 18, linhas: 14, origem: 'nome',
      });
    });

    it('o nome do arquivo vale mais que o da pasta', () => {
      expect(sugerirGrade(3000, 2000, 'C:/Mapas/Taverna 30x20/Porão 15x10.jpg')).toEqual({
        colunas: 15, linhas: 10, origem: 'nome',
      });
    });

    it('pasta com tamanho que deformaria a imagem é ignorada', () => {
      // Base da Ordem 50x22: 7594 × 4782 não tem a proporção de 50 × 22
      expect(sugerirGrade(7594, 4782, `${B}/Base da Ordem 50x22/BaseOrdem.jpg`).origem).not.toBe('nome');
    });

    it('aceita barras invertidas do Windows', () => {
      expect(sugerirGrade(8000, 4980, 'C:\\Croqui\\Base da Ordem 36x22\\GL_BaseOrdem_Outono.jpg')).toMatchObject({
        colunas: 36, linhas: 22, origem: 'nome',
      });
    });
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
