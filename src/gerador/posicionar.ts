/**
 * Posiciona os tokens e os props do plano só em quadrados livres da ocupação: é o código, e não a
 * IA, que garante que nada cai em parede, fora do mapa ou em cima de outra peça. Os membros de um
 * grupo ficam espalhados pelo cômodo e, quando há espaço, longe das paredes.
 */
import { normalizar } from '../biblioteca/itens';

export type Retangulo = { nome: string; x: number; y: number; w: number; h: number };
/** `w` e `h`: quadrados inteiros que o grupo ocupa (token: o tamanho; prop: a área arredondada para cima). */
export type GrupoParaPosicionar = { chave: string; nome: string; quantidade: number; w: number; h: number; onde: string };
/** `x` e `y`: canto superior esquerdo, em quadrados. `indice`: qual membro do grupo. */
export type Posicao = { chave: string; indice: number; x: number; y: number; w: number; h: number };

const QUALQUER = 'qualquer';
const RESTO_DO_MAPA = 'outro lugar do mapa';
/** Distâncias que diferem menos que isto contam como empate. */
const EMPATE = 1e-9;

const palavras = (texto: string) => normalizar(texto).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** "cela" e "celas" são a mesma palavra (plural, gênero); "bar" e "barracão", não. Curtas só iguais. */
function parecidas(a: string, b: string): boolean {
  if (a === b) return true;
  const [curta, longa] = a.length <= b.length ? [a, b] : [b, a];
  return curta.length >= 3 && longa.length - curta.length <= 2 && longa.startsWith(curta);
}

/** Nomes de 1 ou 2 letras ("A", "B") só valem iguais: dentro de outro, pegariam qualquer pedido. */
const MIN_CONTIDO = 3;

/** `parte` aparece em `todo` como palavras inteiras: "bar" está em "o bar", não em "barracão". */
function dentroDe(parte: string, todo: string): boolean {
  const p = palavras(parte).join(' ');
  return p.length >= MIN_CONTIDO && ` ${palavras(todo).join(' ')} `.includes(` ${p} `);
}

/** O cômodo de `onde`: mesmo nome, depois um nome dentro do outro, depois o que divide mais palavras. */
export function acharComodo(onde: string, comodos: Retangulo[]): Retangulo | null {
  const pedido = normalizar(onde).trim();
  if (pedido === '' || pedido === QUALQUER) return null;
  const nome = (comodo: Retangulo) => normalizar(comodo.nome).trim();
  const igual = comodos.find((comodo) => nome(comodo) === pedido);
  if (igual) return igual;
  const contido = comodos.find((comodo) => dentroDe(pedido, nome(comodo)) || dentroDe(nome(comodo), pedido));
  if (contido) return contido;

  const doPedido = palavras(pedido);
  let melhor: Retangulo | null = null;
  let maisPalavras = 0;
  for (const comodo of comodos) {
    const emComum = palavras(comodo.nome).filter((p) => doPedido.some((q) => parecidas(p, q))).length;
    if (emComum > maisPalavras) {
      melhor = comodo;
      maisPalavras = emComum;
    }
  }
  return melhor;
}

const centro = (r: Retangulo) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const distancia = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** Quantas vezes a distância desejada encolhe (× 0,75) antes de aceitar a maior que houver. */
const TENTATIVAS_ESPACO = 3;
const ENCOLHE = 0.75;

type Lugar = { x: number; y: number };

export function posicionar(
  grupos: GrupoParaPosicionar[],
  ocupacao: string[],
  comodos: Retangulo[],
  aleatorio: () => number = Math.random,
): { posicoes: Posicao[]; avisos: string[] } {
  const linhas = ocupacao.length;
  const colunas = ocupacao[0]?.length ?? 0;
  const usado = Array.from({ length: linhas }, () => new Array<boolean>(colunas).fill(false));
  const mapaInteiro: Retangulo = { nome: RESTO_DO_MAPA, x: 0, y: 0, w: colunas, h: linhas };
  /** Centros de tudo o que já foi posto, de todos os grupos. */
  const ocupados: Lugar[] = [];

  const livre = (x: number, y: number, w: number, h: number) => {
    if (x < 0 || y < 0 || x + w > colunas || y + h > linhas) return false;
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) if (ocupacao[j]?.[i] !== '.' || usado[j]?.[i]) return false;
    }
    return true;
  };
  /** Nada encostado, nem na diagonal. */
  const comFolga = (x: number, y: number, w: number, h: number) => {
    for (let j = y - 1; j <= y + h; j++) {
      for (let i = x - 1; i <= x + w; i++) if (usado[j]?.[i]) return false;
    }
    return true;
  };
  /** Nenhuma parede (nem a borda do mapa) no anel de 1 quadrado em volta. */
  const longeDaParede = (x: number, y: number, w: number, h: number) => {
    for (let j = y - 1; j <= y + h; j++) {
      for (let i = x - 1; i <= x + w; i++) if (ocupacao[j]?.[i] !== '.') return false;
    }
    return true;
  };
  const marcar = (x: number, y: number, w: number, h: number) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) usado[j]![i] = true;
  };
  const dentroDaRegiao = (regiao: Retangulo, cx: number, cy: number) =>
    cx > regiao.x && cx < regiao.x + regiao.w && cy > regiao.y && cy < regiao.y + regiao.h;

  /** Lugares livres com o centro da peça dentro da região. */
  const lugares = (regiao: Retangulo, w: number, h: number) => {
    const achados: Lugar[] = [];
    for (let y = 0; y + h <= linhas; y++) {
      for (let x = 0; x + w <= colunas; x++) {
        if (dentroDaRegiao(regiao, x + w / 2, y + h / 2) && livre(x, y, w, h)) achados.push({ x, y });
      }
    }
    return achados;
  };
  /** Quadrados livres e ainda não usados dentro da região. */
  const livresNa = (regiao: Retangulo) => {
    let total = 0;
    for (let y = 0; y < linhas; y++) {
      for (let x = 0; x < colunas; x++) if (dentroDaRegiao(regiao, x + 0.5, y + 0.5) && livre(x, y, 1, 1)) total++;
    }
    return total;
  };
  const aoMaisPerto = (ponto: Lugar) => Math.min(...ocupados.map((o) => distancia(o, ponto)));

  /**
   * Espalha: prefere os lugares longe da parede e, entre eles, os que ficam a pelo menos
   * `sqrt(livres / quantidade)` de tudo o que já foi posto (a distância encolhe se faltar lugar).
   * Sorteia entre os que sobram.
   */
  const escolher = (opcoes: Lugar[], regiao: Retangulo, quantidade: number, w: number, h: number) => {
    const folgados = opcoes.filter((p) => comFolga(p.x, p.y, w, h));
    const base = folgados.length > 0 ? folgados : opcoes;
    const longe = base.filter((p) => longeDaParede(p.x, p.y, w, h));
    const comDistancia = (longe.length > 0 ? longe : base).map((p) => ({
      p,
      d: aoMaisPerto({ x: p.x + w / 2, y: p.y + h / 2 }),
    }));
    let espaco = Math.sqrt(livresNa(regiao) / Math.max(1, quantidade));
    let boas: typeof comDistancia = [];
    for (let tentativa = 0; tentativa <= TENTATIVAS_ESPACO && boas.length === 0; tentativa++) {
      boas = comDistancia.filter((c) => c.d >= espaco - EMPATE);
      espaco *= ENCOLHE;
    }
    if (boas.length === 0) {
      const maior = Math.max(...comDistancia.map((c) => c.d));
      boas = comDistancia.filter((c) => maior - c.d < EMPATE);
    }
    return boas[Math.min(boas.length - 1, Math.floor(aleatorio() * boas.length))]!.p;
  };

  const posicoes: Posicao[] = [];
  const avisos: string[] = [];
  // Os grandes primeiro, para acharem lugar.
  const ordem = [...grupos].sort((a, b) => b.w * b.h - a.w * a.h || b.quantidade - a.quantidade);

  for (const grupo of ordem) {
    const { w, h } = grupo;
    const comodo = acharComodo(grupo.onde, comodos);
    const pedido = normalizar(grupo.onde).trim();
    if (!comodo && pedido !== '' && pedido !== QUALQUER) {
      avisos.push(`Cômodo "${grupo.onde}" não existe; ${grupo.nome} ficou em qualquer lugar.`);
    }
    const regiao = comodo ?? mapaInteiro;
    const vizinhos = comodos
      .filter((c) => c !== regiao)
      .sort((a, b) => distancia(centro(a), centro(regiao)) - distancia(centro(b), centro(regiao)));
    const regioes = regiao === mapaInteiro ? [mapaInteiro] : [regiao, ...vizinhos, mapaInteiro];

    const foramPara = new Map<string, number>();
    let semEspaco = 0;

    for (let indice = 0; indice < grupo.quantidade; indice++) {
      let posto = false;
      for (const r of regioes) {
        const opcoes = lugares(r, w, h);
        if (opcoes.length === 0) continue;
        const lugar = escolher(opcoes, r, grupo.quantidade - indice, w, h);
        marcar(lugar.x, lugar.y, w, h);
        ocupados.push({ x: lugar.x + w / 2, y: lugar.y + h / 2 });
        posicoes.push({ chave: grupo.chave, indice, x: lugar.x, y: lugar.y, w, h });
        if (r !== regiao) foramPara.set(r.nome, (foramPara.get(r.nome) ?? 0) + 1);
        posto = true;
        break;
      }
      if (!posto) semEspaco++;
    }

    for (const [destino, quantos] of foramPara) {
      avisos.push(`Não coube tudo em ${regiao.nome}: ${quantos} de ${grupo.nome} foram para ${destino}.`);
    }
    if (semEspaco > 0) avisos.push(`Sem espaço livre para ${semEspaco} de ${grupo.nome}.`);
  }
  return { posicoes, avisos };
}
