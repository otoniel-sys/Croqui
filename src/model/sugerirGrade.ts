/**
 * Sugere quantos quadrados um battlemap pronto tem, para a janela Novo mapa e para a leitura do banco.
 * Ordem das pistas: tamanho escrito no nome do arquivo ("Taverna 30x20.jpg") ou, se não houver, no
 * nome das pastas, da mais próxima para a raiz ("Igreja 13x26/igreja_noite.jpg"); depois um tamanho
 * de quadrado comum que divida a imagem sem sobra; e por fim uma estimativa com 140 px.
 */
import { nomeDoArquivo } from './criar';
import { GRADE_MAX, GRADE_MIN, PX_POR_QUADRADO_PADRAO } from './esquema';

export type SugestaoGrade = {
  colunas: number;
  linhas: number;
  origem: 'nome' | 'pixels' | 'estimativa';
  /** Havia um tamanho no nome do arquivo ou de uma pasta, mas a proporção dele não serve para a imagem. */
  nomeRecusado?: { colunas: number; linhas: number };
};

type TamanhoDoNome = { colunas: number; linhas: number };

/** Acima disto, a imagem esticada fica visivelmente deformada. */
export const DISTORCAO_TOLERADA = 0.02;
/** Folga para aceitar o tamanho escrito no nome (bordas e cortes de exportação). */
const DISTORCAO_NOME = 0.05;
/** Tamanhos de quadrado usados por quem desenha battlemaps, na ordem de preferência. */
const PX_COMUNS = [140, 100, 70, 256, 200, 128, 150, 300] as const;
/** "30x20" ou "30 × 20", sem pegar pedaços de "1920x1080". */
const TAMANHO_NO_NOME = /(?<!\d)(\d{1,3})\s*[x×]\s*(\d{1,3})(?!\d)/gi;

/**
 * Quanto a imagem estica ao cobrir a grade: 0 = proporção igual; 0,5 = um lado fica 50% maior.
 * Vale igual para imagem deitada ou em pé.
 */
export function distorcao(larguraPx: number, alturaPx: number, colunas: number, linhas: number): number {
  const razao = larguraPx / alturaPx / (colunas / linhas);
  return Math.max(razao, 1 / razao) - 1;
}

const dentroDoLimite = (n: number) => Number.isInteger(n) && n >= GRADE_MIN && n <= GRADE_MAX;

/** O nome do arquivo e depois cada pasta do caminho, da mais próxima para a raiz. */
function nomesCandidatos(arquivo: string): string[] {
  const pastas = arquivo.split(/[\\/]/).slice(0, -1).reverse();
  return [nomeDoArquivo(arquivo), ...pastas];
}

/** O tamanho achado no nome; ou, se nenhum serve, o primeiro que foi recusado pela proporção. */
function peloNome(
  larguraPx: number,
  alturaPx: number,
  arquivo: string,
): { achado: SugestaoGrade } | { recusado: TamanhoDoNome | null } {
  let recusado: TamanhoDoNome | null = null;
  for (const nome of nomesCandidatos(arquivo)) {
    const achado = peloTexto(larguraPx, alturaPx, nome);
    if (achado) return { achado };
    recusado ??= primeiroTamanho(nome);
  }
  return { recusado };
}

function tamanhosDoTexto(texto: string): RegExpExecArray[] {
  return [...texto.matchAll(TAMANHO_NO_NOME)].reverse();
}

function primeiroTamanho(texto: string): TamanhoDoNome | null {
  for (const [, a, b] of tamanhosDoTexto(texto)) {
    const colunas = Number(a);
    const linhas = Number(b);
    if (dentroDoLimite(colunas) && dentroDoLimite(linhas)) return { colunas, linhas };
  }
  return null;
}

function peloTexto(larguraPx: number, alturaPx: number, texto: string): SugestaoGrade | null {
  for (const [, a, b] of tamanhosDoTexto(texto)) {
    for (const [colunas, linhas] of [
      [Number(a), Number(b)],
      [Number(b), Number(a)],
    ] as const) {
      if (
        dentroDoLimite(colunas) &&
        dentroDoLimite(linhas) &&
        distorcao(larguraPx, alturaPx, colunas, linhas) <= DISTORCAO_NOME
      ) {
        return { colunas, linhas, origem: 'nome' };
      }
    }
  }
  return null;
}

function pelosPixels(larguraPx: number, alturaPx: number): SugestaoGrade | null {
  for (const px of PX_COMUNS) {
    const colunas = larguraPx / px;
    const linhas = alturaPx / px;
    if (dentroDoLimite(colunas) && dentroDoLimite(linhas)) return { colunas, linhas, origem: 'pixels' };
  }
  return null;
}

function estimar(larguraPx: number, alturaPx: number): SugestaoGrade {
  const w = larguraPx / PX_POR_QUADRADO_PADRAO;
  const h = alturaPx / PX_POR_QUADRADO_PADRAO;
  const fator = Math.min(1, GRADE_MAX / w, GRADE_MAX / h);
  const limitar = (n: number) => Math.min(GRADE_MAX, Math.max(GRADE_MIN, Math.round(n * fator)));
  return { colunas: limitar(w), linhas: limitar(h), origem: 'estimativa' };
}

export function sugerirGrade(larguraPx: number, alturaPx: number, arquivo: string): SugestaoGrade {
  const pistaDoNome = peloNome(larguraPx, alturaPx, arquivo);
  if ('achado' in pistaDoNome) return pistaDoNome.achado;
  const sugestao = pelosPixels(larguraPx, alturaPx) ?? estimar(larguraPx, alturaPx);
  return pistaDoNome.recusado ? { ...sugestao, nomeRecusado: pistaDoNome.recusado } : sugestao;
}

/** Uma textura de 512 px se repete a cada 4 quadrados de 140 px. */
export function sugerirRepeticaoTextura(larguraPx: number): number {
  return Math.max(1, Math.round(larguraPx / PX_POR_QUADRADO_PADRAO));
}
