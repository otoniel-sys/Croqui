export type LimitesNumero = { min?: number; max?: number; inteiro?: boolean };

/** Lê um número digitado pelo usuário. Devolve null se o texto não for um número. */
export function interpretarNumero(texto: string, limites: LimitesNumero): number | null {
  const limpo = texto.trim().replace(',', '.');
  if (limpo === '') return null;

  const valor = Number(limpo);
  if (!Number.isFinite(valor)) return null;

  const { min = -Infinity, max = Infinity, inteiro = false } = limites;
  return Math.min(max, Math.max(min, inteiro ? Math.round(valor) : valor));
}
