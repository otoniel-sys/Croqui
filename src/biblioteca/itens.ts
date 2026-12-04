/** Regras puras da biblioteca: etiquetas, busca e pastas. */
import { nomeDoArquivo } from '../model/criar';
import type { Categoria, ImagemDaPasta, PastaBiblioteca } from '../platform/biblioteca';

export type ItemBiblioteca = ImagemDaPasta & {
  /** Pasta importada de onde a imagem veio. */
  pasta: string;
  categoria: Categoria;
  nome: string;
  /** Palavras das subpastas e do nome, sem acento e em minúsculas. */
  etiquetas: string[];
};

export type Filtro = { categoria: Categoria; busca: string; soFavoritos: boolean };

export const ROTULO_CATEGORIA: Record<Categoria, string> = {
  mapas: 'Mapas',
  tokens: 'Tokens',
  props: 'Props',
};

/** Minúsculas e sem acentos: "Porão" → "porao". */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** Caminho comparável: sem acento, minúsculo, com `/` e sem barra no fim. */
function chaveDoCaminho(caminho: string): string {
  return normalizar(caminho.replaceAll('\\', '/')).replace(/\/+$/, '');
}

const SEPARADORES = /[\s_.\-/]+/;

/** `C:/Tokens/Criaturas/Zumbi de Sangue.png` (raiz `C:/Tokens`) → criaturas, zumbi, de, sangue. */
export function etiquetasDoCaminho(caminho: string, pastaRaiz: string): string[] {
  const completo = chaveDoCaminho(caminho);
  const raiz = chaveDoCaminho(pastaRaiz);
  const relativo = completo.startsWith(`${raiz}/`) ? completo.slice(raiz.length + 1) : completo.split('/').pop() ?? '';
  const semExtensao = relativo.replace(/\.[^./]+$/, '');
  return [...new Set(semExtensao.split(SEPARADORES).filter(Boolean))];
}

export function criarItens(pasta: PastaBiblioteca, imagens: ImagemDaPasta[]): ItemBiblioteca[] {
  return imagens.map((imagem) => ({
    ...imagem,
    pasta: pasta.caminho,
    categoria: pasta.categoria,
    nome: nomeDoArquivo(imagem.caminho),
    etiquetas: etiquetasDoCaminho(imagem.caminho, pasta.caminho),
  }));
}

/**
 * Itens da categoria, em ordem alfabética. Cada palavra da busca precisa começar alguma etiqueta
 * ou aparecer no nome.
 */
export function filtrarItens(
  itens: ItemBiblioteca[],
  filtro: Filtro,
  favoritos: ReadonlySet<string>,
): ItemBiblioteca[] {
  const palavras = normalizar(filtro.busca).split(/\s+/).filter(Boolean);
  return itens
    .filter((item) => item.categoria === filtro.categoria)
    .filter((item) => !filtro.soFavoritos || favoritos.has(item.caminho))
    .filter((item) => {
      const nome = normalizar(item.nome);
      return palavras.every(
        (palavra) => nome.includes(palavra) || item.etiquetas.some((etiqueta) => etiqueta.startsWith(palavra)),
      );
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
}

/** Acrescenta a pasta, a menos que ela já esteja na biblioteca (com qualquer categoria). */
export function adicionarPasta(
  pastas: PastaBiblioteca[],
  nova: PastaBiblioteca,
): { pastas: PastaBiblioteca[] } | { erro: string } {
  const existente = pastas.find((pasta) => chaveDoCaminho(pasta.caminho) === chaveDoCaminho(nova.caminho));
  if (existente) {
    return { erro: `Essa pasta já está na biblioteca, em ${ROTULO_CATEGORIA[existente.categoria]}.` };
  }
  return { pastas: [...pastas, nova] };
}
