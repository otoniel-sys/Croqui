import type { ReactNode } from 'react';
import css from './ui.module.css';

/** Junta um rótulo a um controle. */
export function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <label className={css.campo}>
      <span className={css.rotulo}>{rotulo}</span>
      {children}
    </label>
  );
}
