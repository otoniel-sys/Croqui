import { describe, expect, it } from 'vitest';
import { imagensDoFundo, validarMapa } from './esquema';
import { mapaDeExemplo } from './mapaDeExemplo';

function errosDe(dados: unknown): string[] {
  const resultado = validarMapa(dados);
  return resultado.ok ? [] : resultado.erros;
}

function algumErroEm(erros: string[], caminho: string): boolean {
  return erros.some((erro) => erro.startsWith(caminho));
}

describe('validarMapa', () => {
  it('aceita um mapa válido e devolve os dados', () => {
    const resultado = validarMapa(mapaDeExemplo());
    expect(resultado).toEqual({ ok: true, mapa: mapaDeExemplo() });
  });

  it('aceita fundo de textura e de imagem que usam imagens existentes', () => {
    const textura = { ...mapaDeExemplo(), background: { tipo: 'textura', imagemId: 'img1', quadrados: 2 } };
    const imagem = { ...mapaDeExemplo(), background: { tipo: 'imagem', imagemId: 'img2' } };
    expect(validarMapa(textura).ok).toBe(true);
    expect(validarMapa(imagem).ok).toBe(true);
  });

  it('recusa o que não é um mapa', () => {
    expect(errosDe(null).length).toBeGreaterThan(0);
    expect(errosDe('texto').length).toBeGreaterThan(0);
    expect(errosDe({}).length).toBeGreaterThan(0);
  });

  it('recusa versão desconhecida', () => {
    expect(algumErroEm(errosDe({ ...mapaDeExemplo(), versao: 0 }), 'versao')).toBe(true);
  });

  it('recusa grade fora de 1 a 100 quadrados ou fracionada', () => {
    const grade = (colunas: number) => ({
      ...mapaDeExemplo(),
      grid: { colunas, linhas: 8, pxPorQuadrado: 140 },
    });
    expect(algumErroEm(errosDe(grade(0)), 'grid.colunas')).toBe(true);
    expect(algumErroEm(errosDe(grade(101)), 'grid.colunas')).toBe(true);
    expect(algumErroEm(errosDe(grade(2.5)), 'grid.colunas')).toBe(true);
  });

  it('recusa tamanho zero ou negativo e aponta onde está o erro', () => {
    const mapa = mapaDeExemplo();
    mapa.props[0]!.w = 0;
    mapa.tokens[1]!.h = -1;
    const erros = errosDe(mapa);
    expect(algumErroEm(erros, 'props[0].w')).toBe(true);
    expect(algumErroEm(erros, 'tokens[1].h')).toBe(true);
  });

  it('recusa rotação fora de 0 até menos de 360', () => {
    const mapa = mapaDeExemplo();
    mapa.props[0]!.rotacao = 360;
    expect(algumErroEm(errosDe(mapa), 'props[0].rotacao')).toBe(true);
  });

  it('recusa imagem que não existe na lista de imagens', () => {
    const mapa = mapaDeExemplo();
    mapa.tokens[0]!.imagemId = 'sumiu';
    const comFundo = { ...mapaDeExemplo(), background: { tipo: 'imagem', imagemId: 'sumiu' } };
    expect(algumErroEm(errosDe(mapa), 'tokens[0].imagemId')).toBe(true);
    expect(algumErroEm(errosDe(comFundo), 'background.imagemId')).toBe(true);
  });

  it('recusa imagem guardada com chave diferente do id', () => {
    const mapa = mapaDeExemplo();
    mapa.imagens.img1 = { ...mapa.imagens.img1!, id: 'outro' };
    expect(algumErroEm(errosDe(mapa), 'imagens.img1.id')).toBe(true);
  });

  it('recusa prop em camada que não existe', () => {
    const mapa = mapaDeExemplo();
    mapa.props[2]!.camadaId = 'sumiu';
    expect(algumErroEm(errosDe(mapa), 'props[2].camadaId')).toBe(true);
  });

  it('recusa mapa sem nenhuma camada', () => {
    const mapa = { ...mapaDeExemplo(), camadas: [], props: [] };
    expect(algumErroEm(errosDe(mapa), 'camadas')).toBe(true);
  });

  it('recusa ids repetidos entre objetos', () => {
    const mapa = mapaDeExemplo();
    mapa.tokens[0]!.id = 'p1';
    expect(algumErroEm(errosDe(mapa), 'tokens[0].id')).toBe(true);
  });

  it('recusa categoria de token desconhecida', () => {
    const mapa = mapaDeExemplo() as unknown as { tokens: { categoria: string }[] };
    mapa.tokens[0]!.categoria = 'dragao';
    expect(algumErroEm(errosDe(mapa), 'tokens[0].categoria')).toBe(true);
  });

  it('escreve as mensagens em português', () => {
    const erros = errosDe({ ...mapaDeExemplo(), nome: 42 });
    expect(erros.join(' ')).toMatch(/esperado|inválid/i);
  });
});

describe('versão do arquivo', () => {
  it('mapa de versão mais nova dá só o erro de versão', () => {
    expect(errosDe({ ...mapaDeExemplo(), versao: 2 })).toEqual([
      'Este mapa foi salvo por uma versão mais nova do Croqui.',
    ]);
  });
});

describe('arquivo que não é mapa', () => {
  it('um JSON de outra coisa dá uma mensagem só, sem nomes de campos', () => {
    expect(errosDe({ name: 'croqui', version: '0.1.0', scripts: {} })).toEqual([
      'Este arquivo não é um mapa do Croqui.',
    ]);
    expect(errosDe([1, 2, 3])).toEqual(['Este arquivo não é um mapa do Croqui.']);
  });

  it('um mapa estragado continua dizendo onde está o problema', () => {
    const semVersao: Record<string, unknown> = { ...mapaDeExemplo() };
    delete semVersao.versao;
    expect(algumErroEm(errosDe(semVersao), 'versao')).toBe(true);
  });
});

describe('fundo mosaico', () => {
  const mosaico = (partes: unknown[]) => ({
    ...mapaDeExemplo(),
    background: { tipo: 'mosaico', cor: '#141414', partes },
  });
  const parte = (imagemId: string, x: number, colunas: number) => ({ imagemId, x, y: 0, colunas, linhas: 8 });

  it('aceita duas partes dentro da grade', () => {
    expect(validarMapa(mosaico([parte('img1', 0, 6), parte('img2', 6, 4)])).ok).toBe(true);
  });

  it('recusa parte com imagem que não existe', () => {
    expect(algumErroEm(errosDe(mosaico([parte('img1', 0, 6), parte('sumiu', 6, 4)])), 'background.partes[1].imagemId')).toBe(true);
  });

  it('recusa parte que passa da grade', () => {
    expect(algumErroEm(errosDe(mosaico([parte('img1', 6, 5)])), 'background.partes[0]')).toBe(true);
  });

  it('recusa mosaico sem partes', () => {
    expect(algumErroEm(errosDe(mosaico([])), 'background.partes')).toBe(true);
  });
});

describe('descrição da geração', () => {
  it('mapa com geracao é válido, e sem ela também', () => {
    expect(validarMapa({ ...mapaDeExemplo(), geracao: { descricao: 'porão' } }).ok).toBe(true);
    expect(validarMapa(mapaDeExemplo()).ok).toBe(true);
  });
});

describe('imagensDoFundo', () => {
  it('lista as imagens que o fundo usa', () => {
    expect(imagensDoFundo({ tipo: 'cor', cor: '#000000' })).toEqual([]);
    expect(imagensDoFundo({ tipo: 'imagem', imagemId: 'a' })).toEqual(['a']);
    expect(imagensDoFundo({ tipo: 'textura', imagemId: 'b', quadrados: 2 })).toEqual(['b']);
    expect(
      imagensDoFundo({
        tipo: 'mosaico',
        cor: '#141414',
        partes: [
          { imagemId: 'a', x: 0, y: 0, colunas: 1, linhas: 1 },
          { imagemId: 'c', x: 1, y: 0, colunas: 1, linhas: 1 },
        ],
      }),
    ).toEqual(['a', 'c']);
  });
});
