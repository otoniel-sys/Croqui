import type { NivelCota } from '../../ia/cota';
import css from './Medidor.module.css';

type Props = {
  rotulo: string;
  /** De 0 a 100. */
  valor: number;
  nivel: NivelCota;
  detalhe?: string | null;
};

/** Barra de quanto já foi usado, com uma marca em 90%, onde a leitura pausa. */
export function Medidor({ rotulo, valor, nivel, detalhe }: Props) {
  const usado = Math.min(100, Math.max(0, valor));
  const texto = `${Math.floor(usado)}%`;
  return (
    <div className={`${css.medidor} ${css[nivel] ?? ''}`}>
      <span className={css.rotulo}>{rotulo}</span>
      <span className={css.valor}>{texto}</span>
      <div
        className={css.trilho}
        role="meter"
        aria-label={rotulo}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.floor(usado)}
        aria-valuetext={detalhe ? `${texto}, ${detalhe}` : texto}
      >
        <div className={css.usado} style={{ width: `${usado}%` }} />
      </div>
      {detalhe && <span className={css.detalhe}>{detalhe}</span>}
    </div>
  );
}
