/**
 * Locais do banco: as variações de um mesmo mapa (dia, noite, sangue…) viram um local só, que a IA
 * lê uma vez. O banco guarda um local por pasta (`battlemaps/Igreja 13x26/…`); dentro da pasta,
 * andares e proporções diferentes viram locais separados. O tamanho em pixels não separa: o mesmo
 * mapa costuma vir em resoluções diferentes.
 */
import { nomeDoArquivo } from '../model/criar';
import { chaveDoCaminho, normalizar, type ItemBiblioteca } from './itens';

export type Variacao = { item: ItemBiblioteca; rotulo: string; comGrade: boolean };
export type Local = {
  id: string;
  nome: string;
  larguraPx: number;
  alturaPx: number;
  /** A imagem que a IA lê. */
  representante: ItemBiblioteca;
  variacoes: Variacao[];
};

/** Diferença de proporção (largura/altura) aceita dentro de um mesmo local. */
const PROPORCAO_TOLERADA = 0.02;
const ANDAR = /(?:^|[\s_-])(\d+ ?andar|\d+a|t[ée]rreo|por[ãa]o|subsolo)(?=$|[\s_-])/i;
const SEPARADORES_DO_NOME = /[_\s-]+/;
/** Prefixos e marcas que não dizem nada sobre a variação. */
const TOKENS_SEM_SENTIDO = new Set(['g', 'gl', 'ap', 'juntado']);

const comBarras = (caminho: string) => caminho.replaceAll('\\', '/').replace(/\/+$/, '');
const ultimaPasta = (caminho: string) => comBarras(caminho).split('/').pop() ?? caminho;

/** Pasta do arquivo dentro da pasta importada, com a caixa original. Arquivo solto: o nome da pasta importada. */
export function pastaDoLocal(caminho: string, pastaRaiz: string): string {
  const completo = comBarras(caminho);
  const raiz = comBarras(pastaRaiz);
  const dentro = chaveDoCaminho(completo).startsWith(`${chaveDoCaminho(raiz)}/`);
  const relativo = dentro ? completo.slice(raiz.length + 1) : completo;
  const barra = relativo.lastIndexOf('/');
  if (barra < 0) return ultimaPasta(raiz);
  return dentro ? relativo.slice(0, barra) : ultimaPasta(relativo.slice(0, barra));
}

/** `1A`, `1 Andar`, `Térreo`, `Porão`… como está escrito no nome do arquivo; sem andar, `null`. */
export function andarDoArquivo(caminho: string): string | null {
  return ANDAR.exec(nomeDoArquivo(caminho))?.[1] ?? null;
}

/** Prefixo `G_` = grade desenhada na imagem. `GL_` é "sem grade" nos packs que usam os dois. */
export function temGrade(caminho: string): boolean {
  return /^g_/i.test(nomeDoArquivo(caminho));
}

const chaveDoAndar = (andar: string | null) => (andar ? normalizar(andar).replace(/\s+/g, '') : '');
const proporcao = (item: ItemBiblioteca) => item.larguraPx / item.alturaPx;

function proporcaoParecida(a: number, b: number): boolean {
  const razao = a / b;
  return Math.max(razao, 1 / razao) - 1 <= PROPORCAO_TOLERADA;
}

type Grupo = {
  pasta: string;
  chavePasta: string;
  andar: string | null;
  chaveAndar: string;
  /** O primeiro item do grupo dá a proporção de referência. */
  primeiro: ItemBiblioteca;
  itens: ItemBiblioteca[];
};

function tokensDoNome(item: ItemBiblioteca): string[] {
  return nomeDoArquivo(item.caminho)
    .split(SEPARADORES_DO_NOME)
    .filter((token) => token && !TOKENS_SEM_SENTIDO.has(token.toLowerCase()));
}

function variacoesDoGrupo(itens: ItemBiblioteca[]): Variacao[] {
  const nomes = itens.map((item) => ({ item, tokens: tokensDoNome(item) }));
  const minusculos = nomes.map(({ tokens }) => new Set(tokens.map((t) => t.toLowerCase())));
  const emTodas = (token: string) => minusculos.every((lista) => lista.has(token.toLowerCase()));
  return nomes.map(({ item, tokens }) => {
    const proprios = tokens.filter((t) => !emTodas(t));
    const rotulo = itens.length > 1 && proprios.length > 0 ? proprios.join(' ') : 'Padrão';
    return { item, rotulo, comGrade: temGrade(item.caminho) };
  });
}

const temDia = (v: Variacao) => tokensDoNome(v.item).some((t) => normalizar(t) === 'dia');

/** Vem antes: sem grade, com "Dia" no nome, rótulo mais curto, ordem alfabética. */
function compararCandidatas(a: Variacao, b: Variacao): number {
  return (
    Number(a.comGrade) - Number(b.comGrade) ||
    Number(temDia(b)) - Number(temDia(a)) ||
    a.rotulo.length - b.rotulo.length ||
    a.item.caminho.localeCompare(b.item.caminho, 'pt')
  );
}

function escolherRepresentante(variacoes: Variacao[], primeiro: ItemBiblioteca): ItemBiblioteca {
  const melhor = variacoes.reduce<Variacao | null>(
    (atual, v) => (atual === null || compararCandidatas(v, atual) < 0 ? v : atual),
    null,
  );
  return melhor?.item ?? primeiro;
}

export function agruparLocais(itens: ItemBiblioteca[]): Local[] {
  const ordenados = [...itens].sort((a, b) => {
    const ca = chaveDoCaminho(a.caminho);
    const cb = chaveDoCaminho(b.caminho);
    return ca < cb ? -1 : ca > cb ? 1 : 0;
  });

  const grupos: Grupo[] = [];
  for (const item of ordenados) {
    const pasta = pastaDoLocal(item.caminho, item.pasta);
    const chavePasta = `${chaveDoCaminho(item.pasta)}/${normalizar(pasta)}`;
    const andar = andarDoArquivo(item.caminho);
    const chaveAndar = chaveDoAndar(andar);
    const grupo = grupos.find(
      (g) =>
        g.chavePasta === chavePasta &&
        g.chaveAndar === chaveAndar &&
        proporcaoParecida(proporcao(item), proporcao(g.primeiro)),
    );
    if (grupo) grupo.itens.push(item);
    else grupos.push({ pasta, chavePasta, andar, chaveAndar, primeiro: item, itens: [item] });
  }

  const locais = grupos.map((grupo): Local => {
    const irmaos = grupos.filter((g) => g.chavePasta === grupo.chavePasta && g.chaveAndar === grupo.chaveAndar);
    const variacoes = variacoesDoGrupo(grupo.itens);
    const representante = escolherRepresentante(variacoes, grupo.primeiro);
    let id = grupo.chavePasta;
    if (grupo.andar) id += `|${grupo.chaveAndar}`;
    if (irmaos.length > 1) id += `|${proporcao(grupo.primeiro).toFixed(2)}`;
    const nomeBase = ultimaPasta(grupo.pasta);
    return {
      id,
      nome: grupo.andar ? `${nomeBase} ${grupo.andar}` : nomeBase,
      larguraPx: representante.larguraPx,
      alturaPx: representante.alturaPx,
      representante,
      variacoes,
    };
  });

  const repeticoes = new Map<string, number>();
  for (const local of locais) repeticoes.set(local.nome, (repeticoes.get(local.nome) ?? 0) + 1);
  return locais
    .map((local) =>
      (repeticoes.get(local.nome) ?? 0) > 1
        ? { ...local, nome: `${local.nome} — ${nomeDoArquivo(local.representante.caminho)}` }
        : local,
    )
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
}
