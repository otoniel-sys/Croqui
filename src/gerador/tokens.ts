/**
 * Imagem de cada token pedido pela IA, escolhida entre os tokens do banco do usuário pelo nome e
 * pelas etiquetas. Tudo local, sem IA.
 */
import { normalizar, type ItemBiblioteca } from '../biblioteca/itens';
import type { CategoriaToken } from '../model/esquema';
import type { EntradaCatalogo } from './sistemas/ordemParanormal';

/** Palavras que não dizem qual é o token. */
const SEM_SENTIDO = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'o', 'a', 'os', 'as', 'com']);

/** `004. (🎲) Zumbi Eletrizante {Lupi}` → zumbi, eletrizante. */
export function palavrasDoNome(nome: string): string[] {
  const semExtras = nome.replace(/\([^)]*\)|\{[^}]*\}/g, ' ');
  return normalizar(semExtras)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((palavra) => palavra.length > 1 && !/^\d+$/.test(palavra) && !SEM_SENTIDO.has(palavra));
}

const ROTULO_NO_CATALOGO: Partial<Record<CategoriaToken, string>> = { criatura: 'Criaturas', npc: 'NPCs', item: 'Itens' };

/** Uma linha por categoria, com os nomes separados por vírgula. */
export function catalogoParaIa(catalogo: readonly EntradaCatalogo[]): string {
  return Object.entries(ROTULO_NO_CATALOGO)
    .map(([categoria, rotulo]) => {
      const nomes = catalogo.filter((entrada) => entrada.categoria === categoria).map((entrada) => entrada.nome);
      return nomes.length > 0 ? `${rotulo}: ${nomes.join(', ')}` : null;
    })
    .filter((linha) => linha !== null)
    .join('\n');
}

type Candidata = { item: ItemBiblioteca; nota: number; palavras: number };

/**
 * As imagens com a melhor nota (variações do mesmo token, como `004. (1) Zumbi Eletrizante`), ou
 * `[]`. Pelo menos uma palavra do nome pedido precisa estar no nome do arquivo: só a pasta
 * (`Criaturas/Sangue/Carente.png`) não basta. Nota: 3 por palavra do nome, 1 por etiqueta. No
 * empate, ficam as de nome mais curto e, se houver, só as favoritas.
 */
export function escolherImagens(
  pedido: { nome: string; etiquetas: string[] },
  itens: ItemBiblioteca[],
  favoritos: ReadonlySet<string>,
): ItemBiblioteca[] {
  const doNome = palavrasDoNome(pedido.nome);
  const etiquetas = [...new Set(pedido.etiquetas.map((etiqueta) => normalizar(etiqueta).trim()).filter(Boolean))];
  const candidatas: Candidata[] = itens.flatMap((item) => {
    const palavrasDoItem = palavrasDoNome(item.nome);
    const noNome = doNome.filter((palavra) => palavrasDoItem.includes(palavra)).length;
    if (noNome === 0) return [];
    const nasEtiquetas = etiquetas.filter((etiqueta) => item.etiquetas.includes(etiqueta)).length;
    return [{ item, nota: 3 * noNome + nasEtiquetas, palavras: palavrasDoItem.length }];
  });
  if (candidatas.length === 0) return [];

  const melhorNota = Math.max(...candidatas.map((c) => c.nota));
  const melhores = candidatas.filter((c) => c.nota === melhorNota);
  const menosPalavras = Math.min(...melhores.map((c) => c.palavras));
  const escolhidas = melhores.filter((c) => c.palavras === menosPalavras).map((c) => c.item);
  const favoritas = escolhidas.filter((item) => favoritos.has(item.caminho));
  return favoritas.length > 0 ? favoritas : escolhidas;
}
