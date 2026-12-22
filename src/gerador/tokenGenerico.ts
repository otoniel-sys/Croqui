/** Token genérico: um círculo com a cor da categoria e a inicial do nome, quando o banco não tem imagem. */
import { normalizar } from '../biblioteca/itens';
import type { CategoriaToken } from '../model/esquema';

export const COR_DO_GENERICO: Record<CategoriaToken, `--${string}`> = {
  jogador: '--cor-token-jogador',
  npc: '--cor-token-npc',
  criatura: '--cor-token-criatura',
  item: '--cor-token-item',
};

/** Primeira letra ou número do nome, sem acento e em maiúscula; sem nenhum, `X` (o mesmo desenho do arquivo `-x`). */
export function inicialDoNome(nome: string): string {
  const achada = /[a-z0-9]/.exec(normalizar(nome));
  return achada ? achada[0].toUpperCase() : 'X';
}

/** `criatura-z.png`. O Rust só aceita esse formato. */
export function arquivoDoGenerico(categoria: CategoriaToken, inicial: string): string {
  const letra = /^[A-Za-z0-9]$/.test(inicial) ? inicial.toLowerCase() : 'x';
  return `${categoria}-${letra}.png`;
}
