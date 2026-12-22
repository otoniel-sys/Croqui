import { describe, expect, it } from 'vitest';
import { acharComodo, posicionar, type GrupoParaPosicionar, type Posicao, type Retangulo } from './posicionar';

/** Sempre o primeiro dos empatados. */
const primeiro = () => 0;

function grupo(nome: string, quantidade: number, onde = 'qualquer', tamanho: 1 | 2 | 3 = 1): GrupoParaPosicionar {
  return { chave: nome, nome, quantidade, tamanho, onde };
}

/** Confere quadrado por quadrado: nada em parede, nada fora, nada sobreposto. */
function conferir(posicoes: Posicao[], ocupacao: string[]) {
  const usados = new Set<string>();
  for (const p of posicoes) {
    for (let y = p.y; y < p.y + p.tamanho; y++) {
      for (let x = p.x; x < p.x + p.tamanho; x++) {
        expect(ocupacao[y]?.[x], `(${x}, ${y}) de ${p.chave}`).toBe('.');
        expect(usados.has(`${x},${y}`), `(${x}, ${y}) repetido`).toBe(false);
        usados.add(`${x},${y}`);
      }
    }
  }
}

const dentro = (p: Posicao, r: Retangulo) =>
  p.x >= r.x && p.y >= r.y && p.x + p.tamanho <= r.x + r.w && p.y + p.tamanho <= r.y + r.h;

const MAPA_10 = [
  '##########',
  '#....#...#',
  '#....#...#',
  '#........#',
  '###.######',
  '#........#',
  '#..##....#',
  '#........#',
  '#........#',
  '##########',
];
const CELAS: Retangulo = { nome: 'Celas', x: 1, y: 5, w: 8, h: 4 };
const NAVE: Retangulo = { nome: 'Nave', x: 1, y: 1, w: 8, h: 3 };

describe('acharComodo', () => {
  it('acha pelo nome parecido', () => {
    expect(acharComodo('Celas', [CELAS, NAVE])).toBe(CELAS);
    expect(acharComodo('cela 2', [CELAS, NAVE])).toBe(CELAS);
    expect(acharComodo('a nave da igreja', [CELAS, NAVE])).toBe(NAVE);
  });

  it('"qualquer" ou um nome que não existe: nenhum', () => {
    expect(acharComodo('qualquer', [CELAS, NAVE])).toBeNull();
    expect(acharComodo('', [CELAS, NAVE])).toBeNull();
    expect(acharComodo('cozinha', [CELAS, NAVE])).toBeNull();
  });

  it('nome curto ou vazio só vale igual, não por estar dentro de outro', () => {
    const curto: Retangulo = { nome: 'A', x: 0, y: 0, w: 2, h: 2 };
    const bar: Retangulo = { nome: 'Bar', x: 2, y: 0, w: 2, h: 2 };
    const vazio: Retangulo = { nome: '  ', x: 4, y: 0, w: 2, h: 2 };
    expect(acharComodo('quarto', [curto, vazio])).toBeNull();
    expect(acharComodo('a', [curto])).toBe(curto);
    expect(acharComodo('barracão', [bar])).toBeNull();
    expect(acharComodo('o bar', [bar])).toBe(bar);
  });
});

describe('posicionar', () => {
  it('nunca põe token em parede, fora do mapa ou em cima de outro', () => {
    const { posicoes } = posicionar(
      [grupo('A', 8), grupo('B', 4, 'Celas', 2), grupo('C', 2, 'Nave', 3), grupo('D', 6, 'Nave')],
      MAPA_10,
      [CELAS, NAVE],
    );
    conferir(posicoes, MAPA_10);
  });

  it('o grupo fica dentro do cômodo pedido, com folga entre eles', () => {
    const { posicoes, avisos } = posicionar([grupo('Zumbi', 3, 'Celas')], MAPA_10, [CELAS, NAVE], primeiro);
    expect(posicoes).toHaveLength(3);
    expect(avisos).toEqual([]);
    expect(posicoes.every((p) => dentro(p, CELAS))).toBe(true);
    for (const a of posicoes) {
      for (const b of posicoes) {
        if (a === b) continue;
        expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThanOrEqual(2);
      }
    }
    expect(posicoes.map((p) => p.indice)).toEqual([0, 1, 2]);
  });

  it('cômodo sem espaço manda o grupo para o vizinho, com aviso', () => {
    const altar: Retangulo = { nome: 'Altar', x: 5, y: 1, w: 1, h: 3 };
    const ocupacao = MAPA_10.map((linha, y) => (y >= 1 && y <= 3 ? `${linha.slice(0, 5)}#${linha.slice(6)}` : linha));
    const { posicoes, avisos } = posicionar([grupo('Cultista', 2, 'Altar')], ocupacao, [altar, NAVE, CELAS], primeiro);
    expect(posicoes).toHaveLength(2);
    expect(posicoes.every((p) => dentro(p, NAVE))).toBe(true);
    expect(avisos).toEqual(['Não coube tudo em Altar: 2 de Cultista foram para Nave.']);
    conferir(posicoes, ocupacao);
  });

  it('sem espaço no mapa, o token fica de fora com aviso', () => {
    const ocupacao = ['####', '#..#', '####'];
    const { posicoes, avisos } = posicionar([grupo('Zumbi de Sangue', 3)], ocupacao, [], primeiro);
    expect(posicoes).toHaveLength(2);
    expect(avisos).toEqual(['Sem espaço livre para 1 de Zumbi de Sangue.']);
    conferir(posicoes, ocupacao);
  });

  it('cômodo que não existe vira qualquer lugar, com aviso', () => {
    const { posicoes, avisos } = posicionar([grupo('Zumbi', 1, 'cozinha')], MAPA_10, [CELAS, NAVE], primeiro);
    expect(posicoes).toHaveLength(1);
    expect(avisos).toEqual(['Cômodo "cozinha" não existe; Zumbi ficou em qualquer lugar.']);
  });

  it('token grande nunca fica com parte fora da grade', () => {
    const ocupacao = ['....', '....', '....'];
    const { posicoes } = posicionar([grupo('Titã', 2, 'qualquer', 3)], ocupacao, [], primeiro);
    expect(posicoes).toHaveLength(1);
    conferir(posicoes, ocupacao);
    expect(posicoes[0]!.x + 3).toBeLessThanOrEqual(4);
  });

  it('com o mesmo sorteio, o mesmo resultado', () => {
    const sorteio = () => {
      let semente = 7;
      return () => ((semente = (semente * 9301 + 49297) % 233280) / 233280);
    };
    const grupos = [grupo('A', 5), grupo('B', 3, 'Celas')];
    expect(posicionar(grupos, MAPA_10, [CELAS, NAVE], sorteio())).toEqual(
      posicionar(grupos, MAPA_10, [CELAS, NAVE], sorteio()),
    );
  });
});
