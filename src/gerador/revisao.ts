/** Regras da tela Rever leitura: trocar um quadrado da ocupação e achar o quadrado sob o ponteiro. */

/** Ocupação com o quadrado trocado. Fora da grade, ou com o mesmo valor, devolve a mesma lista. */
export function pintar(ocupacao: string[], coluna: number, linha: number, valor: '.' | '#'): string[] {
  const atual = ocupacao[linha];
  if (!Number.isInteger(coluna) || atual === undefined || coluna < 0 || coluna >= atual.length) return ocupacao;
  if (atual[coluna] === valor) return ocupacao;
  const nova = [...ocupacao];
  nova[linha] = atual.slice(0, coluna) + valor + atual.slice(coluna + 1);
  return nova;
}

/** Quadrado sob o ponto (em pixels da tela, com a grade começando em 0,0); `null` fora da grade. */
export function quadradoNoPonto(
  x: number,
  y: number,
  ladoPx: number,
  colunas: number,
  linhas: number,
): { coluna: number; linha: number } | null {
  const coluna = Math.floor(x / ladoPx);
  const linha = Math.floor(y / ladoPx);
  if (coluna < 0 || linha < 0 || coluna >= colunas || linha >= linhas) return null;
  return { coluna, linha };
}
