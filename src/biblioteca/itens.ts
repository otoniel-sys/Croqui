/** Regras puras da biblioteca: etiquetas, busca e pastas. */
import { nomeDoArquivo } from '../model/criar';
import type { CategoriaToken } from '../model/esquema';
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

/**
 * Caminho comparável como o Windows compara: minúsculo, com `/` e sem barra no fim.
 * Mantém os acentos: `Porão` e `Porao` são pastas diferentes.
 */
export function chaveDoCaminho(caminho: string): string {
  return caminho.replaceAll('\\', '/').toLowerCase().replace(/\/+$/, '');
}

/** Tudo que não é letra nem número separa palavras: espaço, `_`, `-`, parênteses, colchetes… */
const SEPARADORES = /[^\p{L}\p{N}]+/u;

/** `C:/Tokens/Criaturas/Zumbi de Sangue.png` (raiz `C:/Tokens`) → criaturas, zumbi, de, sangue. */
export function etiquetasDoCaminho(caminho: string, pastaRaiz: string): string[] {
  const completo = chaveDoCaminho(caminho);
  const raiz = chaveDoCaminho(pastaRaiz);
  const relativo = completo.startsWith(`${raiz}/`) ? completo.slice(raiz.length + 1) : completo.split('/').pop() ?? '';
  const semExtensao = normalizar(relativo.replace(/\.[^./]+$/, ''));
  return [...new Set(semExtensao.split(SEPARADORES).filter(Boolean))];
}

const PALAVRAS_CATEGORIA: Record<string, CategoriaToken> = Object.fromEntries([
  ...['jogador', 'jogadores', 'player', 'players', 'pc', 'pcs', 'agente', 'agentes'].map((p) => [p, 'jogador']),
  ...['npc', 'npcs'].map((p) => [p, 'npc']),
  ...['criatura', 'criaturas', 'monstro', 'monstros', 'creature', 'creatures', 'monster', 'monsters'].map((p) => [
    p,
    'criatura',
  ]),
  ...['item', 'itens', 'items', 'objeto', 'objetos'].map((p) => [p, 'item']),
]);

/** Categoria do token pelas pastas e pelo nome: `Criaturas/Zumbi.png` → criatura. Sem pista, NPC. */
export function categoriaDoToken(etiquetas: readonly string[]): CategoriaToken {
  for (const etiqueta of etiquetas) {
    const categoria = PALAVRAS_CATEGORIA[etiqueta];
    if (categoria) return categoria;
  }
  return 'npc';
}

/** `a` é `b` ou fica dentro de `b`. */
const dentroDe = (a: string, b: string) => a === b || a.startsWith(`${b}/`);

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
  const vistos = new Set<string>();
  return itens
    .filter((item) => item.categoria === filtro.categoria)
    .filter((item) => !vistos.has(item.caminho) && Boolean(vistos.add(item.caminho)))
    .filter((item) => !filtro.soFavoritos || favoritos.has(item.caminho))
    .filter((item) => {
      const nome = normalizar(item.nome);
      return palavras.every(
        (palavra) => nome.includes(palavra) || item.etiquetas.some((etiqueta) => etiqueta.startsWith(palavra)),
      );
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
}

/**
 * Acrescenta a pasta, a menos que ela, uma pasta que a contém ou uma pasta dentro dela já esteja
 * na biblioteca (com qualquer categoria). Sem isso, as mesmas imagens apareceriam duas vezes.
 */
export function adicionarPasta(
  pastas: PastaBiblioteca[],
  nova: PastaBiblioteca,
): { pastas: PastaBiblioteca[] } | { erro: string } {
  const chaveNova = chaveDoCaminho(nova.caminho);
  for (const pasta of pastas) {
    const chave = chaveDoCaminho(pasta.caminho);
    const onde = ROTULO_CATEGORIA[pasta.categoria];
    if (chave === chaveNova) return { erro: `Essa pasta já está na biblioteca, em ${onde}.` };
    if (dentroDe(chaveNova, chave)) {
      return { erro: `Essa pasta fica dentro de "${nomeDaPasta(pasta.caminho)}", que já está na biblioteca, em ${onde}.` };
    }
    if (dentroDe(chave, chaveNova)) {
      return {
        erro: `Essa pasta contém "${nomeDaPasta(pasta.caminho)}", que já está na biblioteca, em ${onde}. Remova-a antes.`,
      };
    }
  }
  return { pastas: [...pastas, nova] };
}

/** `C:/Mapas/Patreon` → `Patreon`. */
export const nomeDaPasta = (caminho: string) =>
  caminho.replaceAll('\\', '/').split('/').filter(Boolean).pop() ?? caminho;
