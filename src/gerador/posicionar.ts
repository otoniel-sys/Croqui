/**
 * Posiciona os tokens do plano só em quadrados livres da ocupação: é o código, e não a IA, que
 * garante que nenhum token cai em parede, fora do mapa ou em cima de outro.
 */
import { normalizar } from '../biblioteca/itens';

export type Retangulo = { nome: string; x: number; y: number; w: number; h: number };
export type GrupoParaPosicionar = { chave: string; nome: string; quantidade: number; tamanho: 1 | 2 | 3; onde: string };
/** `x` e `y`: canto superior esquerdo, em quadrados. `indice`: qual membro do grupo. */
export type Posicao = { chave: string; indice: number; x: number; y: number; tamanho: 1 | 2 | 3 };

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

  const livre = (x: number, y: number, t: number) => {
    if (x < 0 || y < 0 || x + t > colunas || y + t > linhas) return false;
    for (let j = y; j < y + t; j++) {
      for (let i = x; i < x + t; i++) if (ocupacao[j]?.[i] !== '.' || usado[j]?.[i]) return false;
    }
    return true;
  };
  /** Nenhum token encostado, nem na diagonal. */
  const comFolga = (x: number, y: number, t: number) => {
    for (let j = y - 1; j <= y + t; j++) {
      for (let i = x - 1; i <= x + t; i++) if (usado[j]?.[i]) return false;
    }
    return true;
  };
  const marcar = (x: number, y: number, t: number) => {
    for (let j = y; j < y + t; j++) for (let i = x; i < x + t; i++) usado[j]![i] = true;
  };

  /** Lugares livres com o centro do token dentro da região. */
  const lugares = (regiao: Retangulo, t: number) => {
    const achados: { x: number; y: number }[] = [];
    for (let y = 0; y + t <= linhas; y++) {
      for (let x = 0; x + t <= colunas; x++) {
        const cx = x + t / 2;
        const cy = y + t / 2;
        const noMeio = cx > regiao.x && cx < regiao.x + regiao.w && cy > regiao.y && cy < regiao.y + regiao.h;
        if (noMeio && livre(x, y, t)) achados.push({ x, y });
      }
    }
    return achados;
  };

  /** O lugar mais perto do alvo, sorteando entre os empatados. */
  const maisPerto = (opcoes: { x: number; y: number }[], alvo: { x: number; y: number }, t: number) => {
    const comDistancia = opcoes.map((p) => ({ p, d: distancia({ x: p.x + t / 2, y: p.y + t / 2 }, alvo) }));
    const menor = Math.min(...comDistancia.map((c) => c.d));
    const empatados = comDistancia.filter((c) => c.d - menor < EMPATE);
    return empatados[Math.min(empatados.length - 1, Math.floor(aleatorio() * empatados.length))]!.p;
  };

  const posicoes: Posicao[] = [];
  const avisos: string[] = [];
  // Os grandes primeiro, para acharem lugar.
  const ordem = [...grupos].sort((a, b) => b.tamanho - a.tamanho || b.quantidade - a.quantidade);

  for (const grupo of ordem) {
    const t = grupo.tamanho;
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

    /** Primeiro membro posto em cada região: os outros ficam perto dele. */
    const ancoras = new Map<Retangulo, { x: number; y: number }>();
    const foramPara = new Map<string, number>();
    let semEspaco = 0;

    for (let indice = 0; indice < grupo.quantidade; indice++) {
      let posto = false;
      for (const r of regioes) {
        const opcoes = lugares(r, t);
        if (opcoes.length === 0) continue;
        const ancora = ancoras.get(r);
        const folgados = opcoes.filter((p) => comFolga(p.x, p.y, t));
        const lugar = maisPerto(folgados.length > 0 ? folgados : opcoes, ancora ?? centro(r), t);
        marcar(lugar.x, lugar.y, t);
        posicoes.push({ chave: grupo.chave, indice, x: lugar.x, y: lugar.y, tamanho: t });
        if (!ancora) ancoras.set(r, { x: lugar.x + t / 2, y: lugar.y + t / 2 });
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
