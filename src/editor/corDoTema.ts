/** O Konva desenha num <canvas>, que não entende `var(--cor)`: lê o valor do token do tema. */
export function corDoTema(token: `--${string}`): string {
  return getComputedStyle(document.documentElement).getPropertyValue(token).trim();
}
