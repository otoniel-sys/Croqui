/**
 * Toda mudança no mapa passa por aqui: cada função recebe um mapa e devolve outro, sem alterar
 * o recebido. Quando nada muda, devolve o MESMO mapa, para o histórico não gravar passo vazio.
 * Pedidos que quebrariam uma regra do modelo (imagem ou camada inexistente, id repetido,
 * excluir a última camada) são ignorados.
 */
import { gerarId as gerarIdPadrao } from './criar';
import { normalizarRotacao } from './encaixe';
import { imagensDoFundo, type Camada, type Fundo, type Imagem, type Mapa, type Nevoa, type Prop, type Token } from './esquema';

/** Menor largura ou altura, em quadrados, que um objeto ou névoa pode ter. */
export const TAMANHO_MINIMO = 0.1;
/** Quanto a cópia anda, em quadrados, para a direita e para baixo ao duplicar. */
export const DESLOCAMENTO_DUPLICAR = 1;

export type MudancaCamada = Partial<Omit<Camada, 'id'>>;
export type MudancaObjeto = Partial<
  Pick<Token, 'nome' | 'x' | 'y' | 'w' | 'h' | 'rotacao' | 'descricao' | 'categoria'>
>;

const CAMPOS_OBJETO = ['nome', 'x', 'y', 'w', 'h', 'rotacao'] as const;
const CAMPOS_TOKEN = [...CAMPOS_OBJETO, 'descricao', 'categoria'] as const;
const CAMPOS_NEVOA = ['x', 'y', 'w', 'h'] as const;

type ComId = { id: string };

// ---------------------------------------------------------------- utilidades

function mesmaLista<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

/** Como `map`, mas devolve a mesma lista se nenhum item mudou. */
function mapear<T>(lista: T[], mudar: (item: T) => T): T[] {
  const nova = lista.map(mudar);
  return mesmaLista(lista, nova) ? lista : nova;
}

/** Como `filter`, mas devolve a mesma lista se nada saiu. */
function filtrar<T>(lista: T[], manter: (item: T) => boolean): T[] {
  const nova = lista.filter(manter);
  return nova.length === lista.length ? lista : nova;
}

/** Copia o item com a mudança; devolve o mesmo item se nenhum campo mudou. */
function aplicar<T extends object>(item: T, mudanca: Partial<T>): T {
  const definidos = Object.entries(mudanca).filter(([, valor]) => valor !== undefined);
  const mudou = definidos.some(([chave, valor]) => item[chave as keyof T] !== valor);
  return mudou ? { ...item, ...Object.fromEntries(definidos) } : item;
}

function escolher<K extends keyof MudancaObjeto>(
  mudanca: MudancaObjeto,
  campos: readonly K[],
): Pick<MudancaObjeto, K> {
  // Todos os campos de MudancaObjeto são opcionais, então começar vazio é válido.
  const escolhida = {} as Pick<MudancaObjeto, K>;
  for (const campo of campos) {
    if (mudanca[campo] !== undefined) escolhida[campo] = mudanca[campo];
  }
  return escolhida;
}

function comListas(mapa: Mapa, props: Prop[], tokens: Token[], fog: Nevoa[]): Mapa {
  if (props === mapa.props && tokens === mapa.tokens && fog === mapa.fog) return mapa;
  return { ...mapa, props, tokens, fog };
}

function idEmUso(mapa: Mapa, id: string): boolean {
  return [mapa.props, mapa.tokens, mapa.fog].some((lista) => lista.some((item) => item.id === id));
}

function imagemExiste(mapa: Mapa, id: string): boolean {
  return Object.hasOwn(mapa.imagens, id);
}

function camadaExiste(mapa: Mapa, id: string): boolean {
  return mapa.camadas.some((camada) => camada.id === id);
}

// ---------------------------------------------------------------- mapa, imagens e fundo

export function renomearMapa(mapa: Mapa, nome: string): Mapa {
  return nome === mapa.nome ? mapa : { ...mapa, nome };
}

export function adicionarImagem(mapa: Mapa, imagem: Imagem): Mapa {
  if (imagemExiste(mapa, imagem.id)) return mapa;
  return { ...mapa, imagens: { ...mapa.imagens, [imagem.id]: imagem } };
}

export function definirFundo(mapa: Mapa, fundo: Fundo): Mapa {
  if (!imagensDoFundo(fundo).every((id) => imagemExiste(mapa, id))) return mapa;
  return { ...mapa, background: fundo };
}

// ---------------------------------------------------------------- camadas

/** A camada nova entra no topo. */
export function adicionarCamada(mapa: Mapa, camada: Camada): Mapa {
  if (camadaExiste(mapa, camada.id)) return mapa;
  return { ...mapa, camadas: [...mapa.camadas, camada] };
}

export function atualizarCamada(mapa: Mapa, id: string, mudanca: MudancaCamada): Mapa {
  const camadas = mapear(mapa.camadas, (c) => (c.id === id ? aplicar<Camada>(c, mudanca) : c));
  return camadas === mapa.camadas ? mapa : { ...mapa, camadas };
}

/** Põe a camada na posição `indice` (0 = embaixo), limitada às pontas. */
export function moverCamada(mapa: Mapa, id: string, indice: number): Mapa {
  const atual = mapa.camadas.findIndex((c) => c.id === id);
  if (atual === -1) return mapa;
  const destino = Math.min(mapa.camadas.length - 1, Math.max(0, Math.round(indice)));
  if (destino === atual) return mapa;
  const camadas = [...mapa.camadas];
  const [camada] = camadas.splice(atual, 1);
  camadas.splice(destino, 0, camada as Camada);
  return { ...mapa, camadas };
}

/** Exclui a camada e os props dela. A última camada nunca é excluída. */
export function excluirCamada(mapa: Mapa, id: string): Mapa {
  if (!camadaExiste(mapa, id) || mapa.camadas.length <= 1) return mapa;
  return {
    ...mapa,
    camadas: mapa.camadas.filter((c) => c.id !== id),
    props: mapa.props.filter((p) => p.camadaId !== id),
  };
}

// ---------------------------------------------------------------- adicionar objetos

/** O prop entra na frente dos outros da mesma camada. */
export function adicionarProp(mapa: Mapa, prop: Prop): Mapa {
  if (
    idEmUso(mapa, prop.id) ||
    !imagemExiste(mapa, prop.imagemId) ||
    !camadaExiste(mapa, prop.camadaId)
  ) {
    return mapa;
  }
  return { ...mapa, props: [...mapa.props, prop] };
}

export function adicionarToken(mapa: Mapa, token: Token): Mapa {
  if (idEmUso(mapa, token.id) || !imagemExiste(mapa, token.imagemId)) return mapa;
  return { ...mapa, tokens: [...mapa.tokens, token] };
}

export function adicionarNevoa(mapa: Mapa, nevoa: Nevoa): Mapa {
  if (idEmUso(mapa, nevoa.id)) return mapa;
  return { ...mapa, fog: [...mapa.fog, nevoa] };
}

// ---------------------------------------------------------------- mover, girar e alterar

/** Move props, tokens e névoa com esses ids. Medidas em quadrados. */
export function moverObjetos(mapa: Mapa, ids: readonly string[], dx: number, dy: number): Mapa {
  if (dx === 0 && dy === 0) return mapa;
  const selecionados = new Set(ids);
  const mover = <T extends ComId & { x: number; y: number }>(item: T): T =>
    selecionados.has(item.id) ? { ...item, x: item.x + dx, y: item.y + dy } : item;
  return comListas(mapa, mapear(mapa.props, mover), mapear(mapa.tokens, mover), mapear(mapa.fog, mover));
}

/** Gira props e tokens em volta do próprio centro. A névoa não gira. */
export function girarObjetos(mapa: Mapa, ids: readonly string[], graus: number): Mapa {
  const selecionados = new Set(ids);
  const girar = <T extends ComId & { rotacao: number }>(item: T): T =>
    selecionados.has(item.id)
      ? aplicar(item, { rotacao: normalizarRotacao(item.rotacao + graus) } as Partial<T>)
      : item;
  return comListas(mapa, mapear(mapa.props, girar), mapear(mapa.tokens, girar), mapa.fog);
}

/**
 * Altera vários objetos de uma vez: `{ [id]: mudança }`. Cada lista só recebe os próprios campos
 * (descrição e categoria só em tokens; nome e rotação não vão para a névoa). O tamanho não fica
 * menor que `TAMANHO_MINIMO` e a rotação fica entre 0 e 360.
 */
export function atualizarObjetos(mapa: Mapa, mudancas: Readonly<Record<string, MudancaObjeto>>): Mapa {
  const mudancaDe = (id: string): MudancaObjeto | undefined => {
    if (!Object.hasOwn(mudancas, id)) return undefined;
    const m = mudancas[id] as MudancaObjeto;
    return {
      ...m,
      w: m.w === undefined ? undefined : Math.max(TAMANHO_MINIMO, m.w),
      h: m.h === undefined ? undefined : Math.max(TAMANHO_MINIMO, m.h),
      rotacao: m.rotacao === undefined ? undefined : normalizarRotacao(m.rotacao),
    };
  };
  const atualizar =
    <T extends ComId>(campos: readonly (keyof MudancaObjeto & keyof T)[]) =>
    (item: T): T => {
      const m = mudancaDe(item.id);
      return m ? aplicar(item, escolher(m, campos) as Partial<T>) : item;
    };

  return comListas(
    mapa,
    mapear(mapa.props, atualizar<Prop>(CAMPOS_OBJETO)),
    mapear(mapa.tokens, atualizar<Token>(CAMPOS_TOKEN)),
    mapear(mapa.fog, atualizar<Nevoa>(CAMPOS_NEVOA)),
  );
}

// ---------------------------------------------------------------- excluir e duplicar

/** Exclui props, tokens e névoa com esses ids. */
export function excluir(mapa: Mapa, ids: readonly string[]): Mapa {
  const selecionados = new Set(ids);
  const manter = (item: ComId) => !selecionados.has(item.id);
  return comListas(
    mapa,
    filtrar(mapa.props, manter),
    filtrar(mapa.tokens, manter),
    filtrar(mapa.fog, manter),
  );
}

/**
 * Copia os objetos com esses ids. Cada cópia fica logo à frente do original, deslocada
 * `DESLOCAMENTO_DUPLICAR` quadrado para a direita e para baixo. Devolve também os ids novos,
 * para a interface selecionar as cópias.
 */
export function duplicar(
  mapa: Mapa,
  ids: readonly string[],
  gerarId: () => string = gerarIdPadrao,
): { mapa: Mapa; novosIds: string[] } {
  const selecionados = new Set(ids);
  const novosIds: string[] = [];
  const copiar = <T extends ComId & { x: number; y: number }>(lista: T[]): T[] =>
    lista.flatMap((item) => {
      if (!selecionados.has(item.id)) return [item];
      const id = gerarId();
      novosIds.push(id);
      return [item, { ...item, id, x: item.x + DESLOCAMENTO_DUPLICAR, y: item.y + DESLOCAMENTO_DUPLICAR }];
    });

  const props = copiar(mapa.props);
  const tokens = copiar(mapa.tokens);
  const fog = copiar(mapa.fog);
  if (novosIds.length === 0) return { mapa, novosIds };
  return { mapa: { ...mapa, props, tokens, fog }, novosIds };
}

// ---------------------------------------------------------------- ordem

/**
 * Passa cada selecionado por cima (direção 1) ou por baixo (-1) do vizinho do mesmo grupo.
 * Selecionados vizinhos andam juntos e não trocam de ordem entre si.
 */
function moverUmPasso<T extends ComId>(
  lista: T[],
  ids: ReadonlySet<string>,
  direcao: 1 | -1,
  mesmoGrupo: (a: T, b: T) => boolean,
): T[] {
  const nova = [...lista];
  const indices = nova.flatMap((item, i) => (ids.has(item.id) ? [i] : []));
  // Começar pela ponta para onde andam: assim os índices que faltam continuam válidos.
  if (direcao === 1) indices.reverse();

  for (const i of indices) {
    const item = nova[i] as T;
    let j = i + direcao;
    while (j >= 0 && j < nova.length && !mesmoGrupo(nova[j] as T, item)) j += direcao;
    const vizinho = nova[j];
    if (!vizinho || ids.has(vizinho.id)) continue;
    nova.splice(i, 1);
    nova.splice(j, 0, item);
  }
  return mesmaLista(lista, nova) ? lista : nova;
}

function mudarOrdem(mapa: Mapa, ids: readonly string[], direcao: 1 | -1): Mapa {
  const selecionados = new Set(ids);
  return comListas(
    mapa,
    moverUmPasso(mapa.props, selecionados, direcao, (a, b) => a.camadaId === b.camadaId),
    moverUmPasso(mapa.tokens, selecionados, direcao, () => true),
    mapa.fog,
  );
}

/** Um passo à frente: props dentro da própria camada, tokens entre tokens. */
export function trazerParaFrente(mapa: Mapa, ids: readonly string[]): Mapa {
  return mudarOrdem(mapa, ids, 1);
}

/** Um passo para trás: props dentro da própria camada, tokens entre tokens. */
export function enviarParaTras(mapa: Mapa, ids: readonly string[]): Mapa {
  return mudarOrdem(mapa, ids, -1);
}

/** Leva os props para a frente da camada escolhida, mantendo a ordem entre eles. */
export function moverParaCamada(mapa: Mapa, ids: readonly string[], camadaId: string): Mapa {
  if (!camadaExiste(mapa, camadaId)) return mapa;
  const selecionados = new Set(ids);
  const vaoMudar = (p: Prop) => selecionados.has(p.id) && p.camadaId !== camadaId;
  const movidos = mapa.props.filter(vaoMudar);
  if (movidos.length === 0) return mapa;
  return {
    ...mapa,
    props: [...mapa.props.filter((p) => !vaoMudar(p)), ...movidos.map((p) => ({ ...p, camadaId }))],
  };
}
