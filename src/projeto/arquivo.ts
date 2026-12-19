/** Regras puras do arquivo do mapa: extensão, nomes e textos de aviso. */

export const EXTENSAO_MAPA = '.mapa.json';
const NOME_PADRAO = 'Mapa sem nome';

/** Todo mapa termina em `.mapa.json`: `Mansao` e `Mansao.json` viram `Mansao.mapa.json`. */
export function garantirExtensao(caminho: string): string {
  const minusculo = caminho.toLowerCase();
  if (minusculo.endsWith(EXTENSAO_MAPA)) return caminho;
  if (minusculo.endsWith('.json')) return `${caminho.slice(0, -'.json'.length)}${EXTENSAO_MAPA}`;
  return `${caminho}${EXTENSAO_MAPA}`;
}

/** Nome do arquivo sem a pasta: `C:/m/Mansao.mapa.json` → `Mansao.mapa.json`. */
export function nomeComExtensao(caminho: string): string {
  return caminho.split(/[\\/]/).pop() ?? caminho;
}

/** `C:/Mapas/Mansao.mapa.json` → `Mansao`. */
export function nomeDoMapa(caminho: string): string {
  const nome = nomeComExtensao(caminho);
  if (nome.toLowerCase().endsWith(EXTENSAO_MAPA)) return nome.slice(0, -EXTENSAO_MAPA.length);
  const ponto = nome.lastIndexOf('.');
  return ponto > 0 ? nome.slice(0, ponto) : nome;
}

/** Tira o que o Windows não aceita num nome de arquivo. Vazio vira `Mapa sem nome`. */
export function nomeDeArquivoSeguro(nome: string): string {
  // eslint-disable-next-line no-control-regex -- caracteres de controle também são proibidos
  const limpo = nome.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim();
  // O Windows também não aceita ponto ou espaço no fim.
  const semPontoNoFim = limpo.replace(/[. ]+$/, '');
  return semPontoNoFim || NOME_PADRAO;
}

/** Até `maximo` itens separados por `separador`, e depois `e mais N`. */
function listaCurta(itens: readonly string[], maximo: number, separador: string): string {
  const mostrados = itens.slice(0, maximo).join(separador);
  const resto = itens.length - maximo;
  return resto > 0 ? `${mostrados} e mais ${resto}` : mostrados;
}

/** Erros do zod para um aviso: no máximo 3, e depois `e mais N`. */
export function resumirErros(erros: readonly string[], maximo = 3): string {
  return listaCurta(erros, maximo, '; ');
}

/** `2 imagens não foram encontradas: barril.png, mesa.png`. */
export function textoFaltando(caminhos: readonly string[]): string {
  const nomes = listaCurta(caminhos.map(nomeComExtensao), 3, ', ');
  return caminhos.length === 1
    ? `1 imagem não foi encontrada: ${nomes}`
    : `${caminhos.length} imagens não foram encontradas: ${nomes}`;
}

/** Título da janela: `Mansão • — Croqui` com alterações pendentes, `Croqui` sem mapa. */
export function tituloDaJanela(nome: string | null, pendente: boolean): string {
  if (nome === null) return 'Croqui';
  return `${nome}${pendente ? ' •' : ''} — Croqui`;
}
