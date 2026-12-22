import {
  GRADE_MAX,
  GRADE_MIN,
  PX_POR_QUADRADO_PADRAO,
  VERSAO_MAPA,
  validarMapa,
  type Camada,
  type CategoriaToken,
  type Fundo,
  type Grade,
  type Imagem,
  type Mapa,
  type Nevoa,
  type Prop,
  type Token,
} from './esquema';

/** O que sobra no mosaico quando os dois mapas têm alturas (ou larguras) diferentes. */
export const COR_SOBRA_MOSAICO = '#141414';

/** Piso cinza-cimento: claro o bastante para a grade escura aparecer. */
export const FUNDO_PADRAO: Fundo = { tipo: 'cor', cor: '#5f5d55' };

export function gerarId(): string {
  return crypto.randomUUID();
}

type OpcoesMapa = {
  nome: string;
  colunas: number;
  linhas: number;
  pxPorQuadrado?: number;
  fundo?: Fundo;
  /** Imagens usadas pelo fundo. */
  imagens?: Imagem[];
};

/** Cria um mapa vazio com uma camada. Lança erro se os dados não formarem um mapa válido. */
export function criarMapa(opcoes: OpcoesMapa): Mapa {
  conferirTamanhoGrade('colunas', opcoes.colunas);
  conferirTamanhoGrade('linhas', opcoes.linhas);

  const mapa: Mapa = {
    versao: VERSAO_MAPA,
    nome: opcoes.nome,
    grid: {
      colunas: opcoes.colunas,
      linhas: opcoes.linhas,
      pxPorQuadrado: opcoes.pxPorQuadrado ?? PX_POR_QUADRADO_PADRAO,
    },
    background: opcoes.fundo ?? FUNDO_PADRAO,
    imagens: Object.fromEntries((opcoes.imagens ?? []).map((imagem) => [imagem.id, imagem])),
    camadas: [novaCamada('Camada 1')],
    props: [],
    tokens: [],
    fog: [],
  };

  const resultado = validarMapa(mapa);
  if (!resultado.ok) throw new Error(`Mapa inválido:\n${resultado.erros.join('\n')}`);
  return mapa;
}

function conferirTamanhoGrade(campo: string, valor: number) {
  if (!Number.isInteger(valor) || valor < GRADE_MIN || valor > GRADE_MAX) {
    throw new RangeError(`${campo} deve ser um número inteiro de ${GRADE_MIN} a ${GRADE_MAX}`);
  }
}

/** Tamanho da imagem em quadrados, reduzido (sem distorcer) se for maior que o mapa. */
export function tamanhoInicialProp(imagem: Imagem, grid: Grade): { w: number; h: number } {
  const w = imagem.larguraPx / grid.pxPorQuadrado;
  const h = imagem.alturaPx / grid.pxPorQuadrado;
  const fator = Math.min(1, grid.colunas / w, grid.linhas / h);
  return { w: w * fator, h: h * fator };
}

type Ponto = { x: number; y: number };

export function novoProp(mapa: Mapa, imagem: Imagem, centro: Ponto, camadaId: string): Prop {
  return {
    id: gerarId(),
    nome: nomeDoArquivo(imagem.arquivo),
    imagemId: imagem.id,
    ...centro,
    ...tamanhoInicialProp(imagem, mapa.grid),
    rotacao: 0,
    camadaId,
  };
}

export function novoToken(imagem: Imagem, centro: Ponto, categoria: CategoriaToken): Token {
  return {
    id: gerarId(),
    nome: nomeDoArquivo(imagem.arquivo),
    imagemId: imagem.id,
    ...centro,
    w: 1,
    h: 1,
    rotacao: 0,
    categoria,
    descricao: '',
  };
}

export function novaCamada(nome: string): Camada {
  return { id: gerarId(), nome, visivel: true, travada: false };
}

export function novaNevoa(retangulo: { x: number; y: number; w: number; h: number }): Nevoa {
  return { id: gerarId(), tipo: 'retangulo', ...retangulo };
}

/** `C:/mapas/Barril.png` → `Barril`. */
export function nomeDoArquivo(caminho: string): string {
  const base = caminho.split(/[\\/]/).pop() ?? caminho;
  const ponto = base.lastIndexOf('.');
  return ponto > 0 ? base.slice(0, ponto) : base;
}
