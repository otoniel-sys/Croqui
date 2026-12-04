import { describe, expect, it } from 'vitest';
import {
  LIMITE_HISTORICO,
  cancelarPrevia,
  confirmarPrevia,
  criarHistorico,
  desfazer,
  podeDesfazer,
  podeRefazer,
  previa,
  refazer,
  registrar,
} from './historico';

type Estado = { valor: number };
const estado = (valor: number): Estado => ({ valor });

describe('histórico', () => {
  it('começa sem nada para desfazer ou refazer', () => {
    const h = criarHistorico(estado(0));
    expect(h.presente).toEqual(estado(0));
    expect(podeDesfazer(h)).toBe(false);
    expect(podeRefazer(h)).toBe(false);
  });

  it('desfaz e refaz', () => {
    let h = criarHistorico(estado(0));
    h = registrar(h, estado(1));
    h = registrar(h, estado(2));
    h = desfazer(h);
    expect(h.presente).toEqual(estado(1));
    h = desfazer(h);
    expect(h.presente).toEqual(estado(0));
    expect(podeDesfazer(h)).toBe(false);
    h = refazer(h);
    expect(h.presente).toEqual(estado(1));
    h = refazer(h);
    expect(h.presente).toEqual(estado(2));
    expect(podeRefazer(h)).toBe(false);
  });

  it('não grava passo quando o estado não mudou', () => {
    const h = criarHistorico(estado(0));
    expect(registrar(h, h.presente)).toBe(h);
  });

  it('desfazer e refazer sem passos devolvem o mesmo histórico', () => {
    const h = criarHistorico(estado(0));
    expect(desfazer(h)).toBe(h);
    expect(refazer(h)).toBe(h);
  });

  it('uma mudança nova depois de desfazer apaga o que dava para refazer', () => {
    let h = criarHistorico(estado(0));
    h = registrar(h, estado(1));
    h = desfazer(h);
    h = registrar(h, estado(5));
    expect(podeRefazer(h)).toBe(false);
    expect(desfazer(h).presente).toEqual(estado(0));
  });

  it(`guarda no máximo ${LIMITE_HISTORICO} passos e esquece os mais antigos`, () => {
    let h = criarHistorico(estado(0));
    for (let i = 1; i <= LIMITE_HISTORICO + 5; i++) h = registrar(h, estado(i));
    expect(h.passado).toHaveLength(LIMITE_HISTORICO);
    expect(h.passado[0]).toEqual(estado(5));
    while (podeDesfazer(h)) h = desfazer(h);
    expect(h.presente).toEqual(estado(5));
  });
});

describe('prévia (arrastar, girar, controle deslizante)', () => {
  it('várias prévias seguidas viram um passo só ao confirmar', () => {
    let h = criarHistorico(estado(0));
    h = previa(h, estado(1));
    h = previa(h, estado(2));
    h = previa(h, estado(3));
    expect(h.presente).toEqual(estado(3));
    expect(podeDesfazer(h)).toBe(false);
    h = confirmarPrevia(h);
    expect(h.passado).toEqual([estado(0)]);
    expect(desfazer(h).presente).toEqual(estado(0));
  });

  it('confirmar sem prévia não muda nada', () => {
    const h = criarHistorico(estado(0));
    expect(confirmarPrevia(h)).toBe(h);
  });

  it('prévia que volta ao estado inicial não grava passo', () => {
    let h = criarHistorico(estado(0));
    const inicial = h.presente;
    h = previa(h, estado(1));
    h = previa(h, inicial);
    h = confirmarPrevia(h);
    expect(podeDesfazer(h)).toBe(false);
  });

  it('cancelar volta ao estado de antes da prévia', () => {
    let h = criarHistorico(estado(0));
    h = previa(h, estado(1));
    h = previa(h, estado(2));
    h = cancelarPrevia(h);
    expect(h.presente).toEqual(estado(0));
    expect(podeDesfazer(h)).toBe(false);
  });

  it('registrar ou desfazer no meio de uma prévia confirma ela antes', () => {
    let h = criarHistorico(estado(0));
    h = previa(h, estado(1));
    h = registrar(h, estado(2));
    expect(h.passado).toEqual([estado(0), estado(1)]);

    let g = criarHistorico(estado(0));
    g = previa(g, estado(1));
    g = desfazer(g);
    expect(g.presente).toEqual(estado(0));
    expect(refazer(g).presente).toEqual(estado(1));
  });
});
