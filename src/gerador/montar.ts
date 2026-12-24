/**
 * Monta o mapa gerado: o fundo (um local, ou dois lado a lado num mosaico) com a ocupação e os
 * cômodos na grade final, e depois os tokens nos quadrados que `posicionar` escolheu.
 */
import { normalizar } from '../biblioteca/itens';
import { garantirImagem } from '../model/colocar';
import { COR_SOBRA_MOSAICO, criarMapa, gerarId as gerarIdPadrao } from '../model/criar';
import { GRADE_MAX, type CategoriaToken, type Fundo, type Imagem, type Mapa } from '../model/esquema';
import { adicionarToken } from '../model/operacoes';
import type { LeituraMapa } from './leitura';
import { posicionar, type Retangulo } from './posicionar';

export type FundoMontado = {
  colunas: number;
  linhas: number;
  fundo: Fundo;
  imagens: Imagem[];
  ocupacao: string[];
  comodos: Retangulo[];
  avisos: string[];
};

export type TokenDoPlano = {
  nome: string;
  categoria: CategoriaToken;
  quantidade: number;
  tamanho: 1 | 2 | 3;
  descricao: string;
  onde: string;
};
/** Imagem de um token. Um token do plano pode ter várias (variações), usadas em rodízio. */
export type ImagemDeToken = { arquivo: string; larguraPx: number; alturaPx: number };

/** Nome do local da leitura: a pasta da imagem (`battlemaps/Porão/mapa.jpg` → Porão). */
function nomeDaLeitura(leitura: LeituraMapa): string {
  const partes = leitura.arquivo.split(/[\\/]/);
  return partes.at(-2) ?? partes.at(-1) ?? leitura.arquivo;
}

/** Nome do arquivo, sem a pasta e a extensão. */
function arquivoDaLeitura(leitura: LeituraMapa): string {
  return (leitura.arquivo.split(/[\\/]/).at(-1) ?? leitura.arquivo).replace(/\.[^.]+$/, '');
}

function imagemDaLeitura(leitura: LeituraMapa, id: string): Imagem {
  return { id, arquivo: leitura.arquivo, larguraPx: leitura.larguraPx, alturaPx: leitura.alturaPx };
}

function umLocal(leitura: LeituraMapa, gerarId: () => string, avisos: string[]): FundoMontado {
  const imagem = imagemDaLeitura(leitura, gerarId());
  return {
    colunas: leitura.grade.colunas,
    linhas: leitura.grade.linhas,
    fundo: { tipo: 'imagem', imagemId: imagem.id },
    imagens: [imagem],
    ocupacao: leitura.ocupacao,
    comodos: leitura.comodos,
    avisos,
  };
}

export function montarFundo(
  leituras: [LeituraMapa] | [LeituraMapa, LeituraMapa],
  lado: 'leste' | 'sul',
  gerarId: () => string = gerarIdPadrao,
): FundoMontado {
  const [a, b] = leituras;
  if (!b) return umLocal(a, gerarId, []);

  const leste = lado === 'leste';
  const colunas = leste ? a.grade.colunas + b.grade.colunas : Math.max(a.grade.colunas, b.grade.colunas);
  const linhas = leste ? Math.max(a.grade.linhas, b.grade.linhas) : a.grade.linhas + b.grade.linhas;
  if (colunas > GRADE_MAX || linhas > GRADE_MAX) {
    return umLocal(a, gerarId, [`Os dois locais juntos passam de ${GRADE_MAX} quadrados; usei só ${nomeDaLeitura(a)}.`]);
  }

  const deslocamento = leste ? { x: a.grade.colunas, y: 0 } : { x: 0, y: a.grade.linhas };
  const grade = Array.from({ length: linhas }, () => new Array<string>(colunas).fill('#'));
  const copiar = (leitura: LeituraMapa, dx: number, dy: number) =>
    leitura.ocupacao.forEach((linha, y) => [...linha].forEach((c, x) => (grade[y + dy]![x + dx] = c)));
  copiar(a, 0, 0);
  copiar(b, deslocamento.x, deslocamento.y);

  // Um nome nos dois locais ganha o nome do local entre parênteses, para os avisos dizerem qual é.
  // Dois andares da mesma pasta têm o mesmo nome de local: aí vale o nome do arquivo.
  const mesmaPasta = nomeDaLeitura(a) === nomeDaLeitura(b);
  const rotulo = (local: LeituraMapa) => (mesmaPasta ? arquivoDaLeitura(local) : nomeDaLeitura(local));
  const nomesDeB = new Set(b.comodos.map((c) => normalizar(c.nome)));
  const nomesDeA = new Set(a.comodos.map((c) => normalizar(c.nome)));
  const comodo = (c: Retangulo, repetidos: Set<string>, local: LeituraMapa, dx: number, dy: number): Retangulo => ({
    nome: repetidos.has(normalizar(c.nome)) ? `${c.nome} (${rotulo(local)})` : c.nome,
    x: c.x + dx,
    y: c.y + dy,
    w: c.w,
    h: c.h,
  });

  const [imagemA, imagemB] = [imagemDaLeitura(a, gerarId()), imagemDaLeitura(b, gerarId())];
  return {
    colunas,
    linhas,
    fundo: {
      tipo: 'mosaico',
      cor: COR_SOBRA_MOSAICO,
      partes: [
        { imagemId: imagemA.id, x: 0, y: 0, colunas: a.grade.colunas, linhas: a.grade.linhas },
        { imagemId: imagemB.id, ...deslocamento, colunas: b.grade.colunas, linhas: b.grade.linhas },
      ],
    },
    imagens: [imagemA, imagemB],
    ocupacao: grade.map((linha) => linha.join('')),
    comodos: [
      ...a.comodos.map((c) => comodo(c, nomesDeB, a, 0, 0)),
      ...b.comodos.map((c) => comodo(c, nomesDeA, b, deslocamento.x, deslocamento.y)),
    ],
    avisos: [],
  };
}

export function montarMapaGerado(entrada: {
  nome: string;
  descricao: string;
  fundo: FundoMontado;
  tokens: TokenDoPlano[];
  imagens: ImagemDeToken[][];
  aleatorio?: () => number;
  gerarId?: () => string;
}): { mapa: Mapa; avisos: string[] } {
  const { fundo, tokens, imagens } = entrada;
  const gerarId = entrada.gerarId ?? gerarIdPadrao;
  let mapa: Mapa = {
    ...criarMapa({
      nome: entrada.nome,
      colunas: fundo.colunas,
      linhas: fundo.linhas,
      fundo: fundo.fundo,
      imagens: fundo.imagens,
    }),
    geracao: { descricao: entrada.descricao },
  };

  const grupos = tokens.map((token, i) => ({
    chave: String(i),
    nome: token.nome,
    quantidade: token.quantidade,
    w: token.tamanho,
    h: token.tamanho,
    onde: token.onde,
  }));
  const { posicoes, avisos } = posicionar(grupos, fundo.ocupacao, fundo.comodos, entrada.aleatorio);
  // Na ordem do plano, para a lista de camadas ficar arrumada.
  const ordenadas = [...posicoes].sort((p, q) => Number(p.chave) - Number(q.chave) || p.indice - q.indice);

  for (const posicao of ordenadas) {
    const token = tokens[Number(posicao.chave)];
    const opcoes = imagens[Number(posicao.chave)] ?? [];
    const imagem = opcoes[posicao.indice % Math.max(1, opcoes.length)];
    if (!token || !imagem) continue;
    const comImagem = garantirImagem(mapa, imagem, gerarId);
    const t = posicao.w;
    mapa = adicionarToken(comImagem.mapa, {
      id: gerarId(),
      nome: token.quantidade > 1 ? `${token.nome} ${posicao.indice + 1}` : token.nome,
      imagemId: comImagem.imagemId,
      x: posicao.x + t / 2,
      y: posicao.y + t / 2,
      w: t,
      h: t,
      rotacao: 0,
      categoria: token.categoria,
      descricao: token.descricao,
    });
  }
  return { mapa, avisos: [...fundo.avisos, ...avisos] };
}
