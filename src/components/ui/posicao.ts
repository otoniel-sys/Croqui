const MARGEM = 4;

/** Posiciona um elemento flutuante sem deixá-lo sair da janela. */
export function caberNaTela(elemento: HTMLElement, x: number, y: number) {
  const { width, height } = elemento.getBoundingClientRect();
  const esquerda = Math.max(MARGEM, Math.min(x, window.innerWidth - width - MARGEM));
  const topo = Math.max(MARGEM, Math.min(y, window.innerHeight - height - MARGEM));
  elemento.style.left = `${esquerda}px`;
  elemento.style.top = `${topo}px`;
}
