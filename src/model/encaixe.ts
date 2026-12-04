/** Deixa o ângulo entre 0 e menos de 360 graus. */
export function normalizarRotacao(graus: number): number {
  const r = ((graus % 360) + 360) % 360;
  return r === 0 ? 0 : r; // evita -0
}

/**
 * Encaixa um eixo na grade: alinha a borda do objeto às linhas e devolve o centro.
 * Um tamanho fracionado ocupa o número inteiro de quadrados mais próximo (no mínimo 1).
 */
export function encaixarEixo(centro: number, tamanho: number): number {
  const ocupado = Math.max(1, Math.round(tamanho));
  return Math.round(centro - ocupado / 2) + ocupado / 2;
}

type Caixa = { x: number; y: number; w: number; h: number; rotacao: number };

/** Encaixa o centro de um objeto. Girado perto de 90° ou 270°, a largura fica no eixo y. */
export function encaixar({ x, y, w, h, rotacao }: Caixa): { x: number; y: number } {
  const resto = normalizarRotacao(rotacao) % 180;
  const deLado = resto > 45 && resto < 135;
  return {
    x: encaixarEixo(x, deLado ? h : w),
    y: encaixarEixo(y, deLado ? w : h),
  };
}
