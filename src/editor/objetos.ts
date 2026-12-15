/** Regras puras dos objetos no editor: seleção, arraste, transformação e ordem de desenho. */
import { encaixar, normalizarRotacao } from '../model/encaixe';
import type { Mapa, Prop } from '../model/esquema';
import { atualizarObjetos, girarObjetos, type MudancaObjeto } from '../model/operacoes';
import type { Ponto } from './camera';

/** Posição (centro), tamanho e rotação de um objeto, em quadrados e graus. */
export type Caixa = { x: number; y: number; w: number; h: number; rotacao: number };

/** Tokens e props de camadas visíveis e destravadas. A névoa tem ferramenta própria. */
export function selecionaveis(mapa: Mapa): ReadonlySet<string> {
  const livres = new Set(mapa.camadas.filter((c) => c.visivel && !c.travada).map((c) => c.id));
  return new Set([
    ...mapa.tokens.map((token) => token.id),
    ...mapa.props.filter((prop) => livres.has(prop.camadaId)).map((prop) => prop.id),
  ]);
}

/** A seleção sem ids que sumiram (desfazer, excluir) ou deixaram de ser selecionáveis. */
export function selecaoValida(mapa: Mapa, selecao: readonly string[]): string[] {
  const validos = selecionaveis(mapa);
  return selecao.filter((id) => validos.has(id));
}

/** Seleção depois de clicar num objeto; `somar` é o Shift. */
export function clicarObjeto(selecao: readonly string[], id: string, somar: boolean): string[] {
  if (somar) return selecao.includes(id) ? selecao.filter((item) => item !== id) : [...selecao, id];
  // Clicar num objeto já selecionado mantém o grupo, para arrastar todos juntos.
  return selecao.includes(id) ? [...selecao] : [id];
}

/** Quanto o objeto anda até o centro novo (encaixado na grade, se pedido). */
export function deslocamentoDoArraste(objeto: Caixa, novoCentro: Ponto, encaixarNaGrade: boolean) {
  const destino = encaixarNaGrade ? encaixar({ ...objeto, ...novoCentro }) : novoCentro;
  return { dx: destino.x - objeto.x, dy: destino.y - objeto.y };
}

type NoTransformado = { x: number; y: number; rotacao: number; escalaX: number; escalaY: number };

/** Mudança no objeto depois de girar ou redimensionar no Konva (posição do nó em px, no centro). */
export function mudancaDaTransformacao(
  objeto: Caixa,
  no: NoTransformado,
  pxPorQuadrado: number,
  encaixarNaGrade: boolean,
): MudancaObjeto {
  const caixa = {
    x: no.x / pxPorQuadrado,
    y: no.y / pxPorQuadrado,
    w: objeto.w * Math.abs(no.escalaX),
    h: objeto.h * Math.abs(no.escalaY),
    rotacao: normalizarRotacao(no.rotacao),
  };
  return encaixarNaGrade ? { ...caixa, ...encaixar(caixa) } : caixa;
}

const quase = (a: number, b: number) => Math.abs(a - b) < 1e-6;

const estaEncaixado = (caixa: Caixa) => {
  const encaixado = encaixar(caixa);
  return quase(encaixado.x, caixa.x) && quase(encaixado.y, caixa.y);
};

const deLado = (rotacao: number) => {
  const resto = normalizarRotacao(rotacao) % 180;
  return resto > 45 && resto < 135;
};

/**
 * Gira os objetos (R, Shift+R). Quem estava encaixado na grade continua encaixado: um 2×1 de lado
 * ocupa outros quadrados, então o centro anda meio quadrado. De lado ele vai para baixo e para a
 * direita; de pé, volta. Assim girar e desgirar devolve o objeto ao mesmo lugar. Quem estava fora
 * da grade (solto com Alt) só gira.
 */
export function girarMantendoEncaixe(mapa: Mapa, ids: readonly string[], graus: number): Mapa {
  const selecionados = new Set(ids);
  const encaixadosAntes = new Set(
    [...mapa.props, ...mapa.tokens].filter((o) => selecionados.has(o.id) && estaEncaixado(o)).map((o) => o.id),
  );
  const girado = girarObjetos(mapa, ids, graus);
  const mudancas: Record<string, MudancaObjeto> = {};
  for (const objeto of [...girado.props, ...girado.tokens]) {
    if (!encaixadosAntes.has(objeto.id) || estaEncaixado(objeto)) continue;
    const passo = deLado(objeto.rotacao) ? 0.5 : -0.5;
    const encaixado = encaixar(objeto);
    mudancas[objeto.id] = {
      x: quase(encaixado.x, objeto.x) ? objeto.x : objeto.x + passo,
      y: quase(encaixado.y, objeto.y) ? objeto.y : objeto.y + passo,
    };
  }
  return Object.keys(mudancas).length ? atualizarObjetos(girado, mudancas) : girado;
}

/** Props na ordem de desenho: camadas visíveis de baixo para cima, e a ordem da lista em cada uma. */
export function propsEmOrdem(mapa: Mapa): Prop[] {
  return mapa.camadas
    .filter((camada) => camada.visivel)
    .flatMap((camada) => mapa.props.filter((prop) => prop.camadaId === camada.id));
}

/** A camada pedida, se existir; senão, a de cima. */
export function camadaAtivaValida(mapa: Mapa, id: string | null): string {
  const existe = mapa.camadas.some((camada) => camada.id === id);
  // O modelo garante pelo menos uma camada.
  return existe && id !== null ? id : (mapa.camadas.at(-1)?.id ?? '');
}

/** "Camada N" para uma camada nova, sem repetir um nome que já existe. */
export function nomeDaNovaCamada(mapa: Mapa): string {
  const nomes = new Set(mapa.camadas.map((camada) => camada.nome));
  let numero = mapa.camadas.length + 1;
  while (nomes.has(`Camada ${numero}`)) numero++;
  return `Camada ${numero}`;
}
