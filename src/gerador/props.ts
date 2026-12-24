/**
 * Props do banco do usuário para o gerador: o vocabulário curto que vai no pedido à IA e o tamanho
 * do prop no mapa. Tudo local, sem IA.
 */
import type { ItemBiblioteca } from '../biblioteca/itens';
import { escolherImagens, palavrasDoNome } from './tokens';

export const MAX_PALAVRAS_POR_PASTA = 15;
/** Lado menor de um prop, em quadrados: menos que isso some no mapa. */
const LADO_MINIMO = 0.5;
const SEM_PASTA = 'Outros';
/** Começos de palavras de cor (`azulclaro`, `vermelho`, `pretas`): não dizem o que é o prop. */
const CORES = [
  'azul',
  'verde',
  'vermelh',
  'amarel',
  'branc',
  'pret',
  'rox',
  'rosa',
  'cinz',
  'marrom',
  'laranj',
  'larani',
  'dourad',
  'prata',
];
/** Prefixos de pack (`AP_mesa`). */
const SEM_SENTIDO = new Set(['ap']);

const util = (palavra: string) =>
  !/\d/.test(palavra) && !SEM_SENTIDO.has(palavra) && !CORES.some((cor) => palavra.startsWith(cor));

/** Primeira subpasta dentro da pasta importada (`Símbolos e Rituais`), ou "Outros" se a imagem está na raiz. */
function pastaDoItem(item: ItemBiblioteca): string {
  const caminho = item.caminho.replaceAll('\\', '/');
  const raiz = item.pasta.replaceAll('\\', '/').replace(/\/+$/, '');
  const relativo = caminho.toLowerCase().startsWith(`${raiz.toLowerCase()}/`) ? caminho.slice(raiz.length + 1) : '';
  const partes = relativo.split('/');
  return partes.length > 1 ? partes[0]! : SEM_PASTA;
}

/**
 * Uma linha por pasta (`Luzes: lampada, tocha`), em ordem alfabética, com as até 15 palavras mais
 * frequentes nos nomes dos arquivos. Sem props, `''`.
 */
export function vocabularioDeProps(itens: ItemBiblioteca[]): string {
  const porPasta = new Map<string, Map<string, number>>();
  for (const item of itens) {
    const pasta = pastaDoItem(item);
    const contagem = porPasta.get(pasta) ?? new Map<string, number>();
    porPasta.set(pasta, contagem);
    for (const palavra of new Set(palavrasDoNome(item.nome).filter(util))) {
      contagem.set(palavra, (contagem.get(palavra) ?? 0) + 1);
    }
  }
  return [...porPasta]
    .filter(([, contagem]) => contagem.size > 0)
    .sort(([a], [b]) => a.localeCompare(b, 'pt'))
    .map(([pasta, contagem]) => {
      const palavras = [...contagem]
        .sort(([a, x], [b, y]) => y - x || a.localeCompare(b, 'pt'))
        .slice(0, MAX_PALAVRAS_POR_PASTA)
        .map(([palavra]) => palavra);
      return `${pasta}: ${palavras.join(', ')}`;
    })
    .join('\n');
}

/**
 * Imagens de um prop: pelo nome, como os tokens; se o nome não acha nada ("Círculo ritual" num pack
 * que só tem "pentagrama"), pelas etiquetas, que a IA tira do vocabulário do banco.
 */
export function escolherImagensDeProp(
  pedido: { nome: string; etiquetas: string[] },
  itens: ItemBiblioteca[],
  favoritos: ReadonlySet<string>,
): ItemBiblioteca[] {
  const peloNome = escolherImagens(pedido, itens, favoritos);
  if (peloNome.length > 0 || pedido.etiquetas.length === 0) return peloNome;
  return escolherImagens({ nome: pedido.etiquetas.join(' '), etiquetas: pedido.etiquetas }, itens, favoritos);
}

/** Tamanho no mapa, em quadrados: o lado maior é `lado`, com a proporção da imagem. */
export function tamanhoDoProp(imagem: { larguraPx: number; alturaPx: number }, lado: number): { w: number; h: number } {
  const maior = Math.max(imagem.larguraPx, imagem.alturaPx);
  if (maior <= 0) return { w: lado, h: lado };
  return {
    w: Math.max(LADO_MINIMO, (lado * imagem.larguraPx) / maior),
    h: Math.max(LADO_MINIMO, (lado * imagem.alturaPx) / maior),
  };
}
