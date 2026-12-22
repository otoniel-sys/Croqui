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

export type Quadrado = { coluna: number; linha: number };

/**
 * Pinta a reta de quadrados de `de` até `ate` (Bresenham): o ponteiro rápido pula quadrados entre um
 * evento e outro, e sem isso o traço sairia furado.
 */
export function pintarLinha(ocupacao: string[], de: Quadrado, ate: Quadrado, valor: '.' | '#'): string[] {
  const dx = Math.abs(ate.coluna - de.coluna);
  const dy = -Math.abs(ate.linha - de.linha);
  const passoX = de.coluna < ate.coluna ? 1 : -1;
  const passoY = de.linha < ate.linha ? 1 : -1;
  let { coluna, linha } = de;
  let erro = dx + dy;
  let resultado = ocupacao;
  for (;;) {
    resultado = pintar(resultado, coluna, linha, valor);
    if (coluna === ate.coluna && linha === ate.linha) return resultado;
    const dobro = 2 * erro;
    if (dobro >= dy) {
      erro += dy;
      coluna += passoX;
    }
    if (dobro <= dx) {
      erro += dx;
      linha += passoY;
    }
  }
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
