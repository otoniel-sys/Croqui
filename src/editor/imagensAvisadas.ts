/**
 * Imagens que não abriram e já ganharam aviso. Abrir um mapa com várias imagens faltando dá um
 * aviso só (de `projeto/acoes`), e as camadas do canvas não repetem um aviso por imagem.
 */
const avisadas = new Set<string>();

export function jaAvisada(caminho: string): boolean {
  return avisadas.has(caminho);
}

export function marcarAvisadas(caminhos: readonly string[]): void {
  for (const caminho of caminhos) avisadas.add(caminho);
}

/** Recomeça a lista: um arquivo que voltou a faltar num mapa aberto depois ganha aviso de novo. */
export function esquecerAvisadas(): void {
  avisadas.clear();
}
