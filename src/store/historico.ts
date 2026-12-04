/**
 * Histórico de desfazer/refazer, sem dependências.
 *
 * Gestos contínuos (arrastar, girar, controle deslizante) usam `previa` a cada movimento
 * e `confirmarPrevia` ao soltar: o gesto inteiro vira um passo só.
 */

export const LIMITE_HISTORICO = 100;

export type Historico<T> = {
  readonly passado: readonly T[];
  readonly presente: T;
  readonly futuro: readonly T[];
  /** Estado de antes da prévia em andamento, ou `null` se não houver prévia. */
  readonly previaDesde: { readonly estado: T } | null;
};

export function criarHistorico<T>(presente: T): Historico<T> {
  return { passado: [], presente, futuro: [], previaDesde: null };
}

export function podeDesfazer<T>(h: Historico<T>): boolean {
  return h.passado.length > 0;
}

export function podeRefazer<T>(h: Historico<T>): boolean {
  return h.futuro.length > 0;
}

function gravar<T>(h: Historico<T>, anterior: T, novo: T): Historico<T> {
  return {
    passado: [...h.passado, anterior].slice(-LIMITE_HISTORICO),
    presente: novo,
    futuro: [],
    previaDesde: null,
  };
}

/** Grava uma mudança como um passo. O mesmo estado (mesma referência) não grava nada. */
export function registrar<T>(h: Historico<T>, novo: T): Historico<T> {
  const base = confirmarPrevia(h);
  return novo === base.presente ? base : gravar(base, base.presente, novo);
}

/** Mostra uma mudança sem gravar passo. */
export function previa<T>(h: Historico<T>, novo: T): Historico<T> {
  if (novo === h.presente) return h;
  return { ...h, presente: novo, previaDesde: h.previaDesde ?? { estado: h.presente } };
}

/** Grava a prévia em andamento como um passo só. */
export function confirmarPrevia<T>(h: Historico<T>): Historico<T> {
  if (!h.previaDesde) return h;
  const inicio = h.previaDesde.estado;
  return inicio === h.presente ? { ...h, previaDesde: null } : gravar(h, inicio, h.presente);
}

/** Descarta a prévia em andamento e volta ao estado de antes dela. */
export function cancelarPrevia<T>(h: Historico<T>): Historico<T> {
  if (!h.previaDesde) return h;
  return { ...h, presente: h.previaDesde.estado, previaDesde: null };
}

export function desfazer<T>(h: Historico<T>): Historico<T> {
  const base = confirmarPrevia(h);
  if (base.passado.length === 0) return base;
  return {
    passado: base.passado.slice(0, -1),
    presente: base.passado[base.passado.length - 1] as T,
    futuro: [base.presente, ...base.futuro],
    previaDesde: null,
  };
}

export function refazer<T>(h: Historico<T>): Historico<T> {
  const base = confirmarPrevia(h);
  if (base.futuro.length === 0) return base;
  return {
    passado: [...base.passado, base.presente].slice(-LIMITE_HISTORICO),
    presente: base.futuro[0] as T,
    futuro: base.futuro.slice(1),
    previaDesde: null,
  };
}
