import type { ReactNode } from 'react';
import css from './ui.module.css';

type Props = {
  rotulo: string;
  /** Rótulo só para leitores de tela, quando o contexto já deixa claro o que é o campo. */
  rotuloOculto?: boolean;
  children: ReactNode;
};

/** Junta um rótulo a um controle. */
export function Campo({ rotulo, rotuloOculto = false, children }: Props) {
  return (
    <label className={css.campo}>
      <span className={rotuloOculto ? css.somenteLeitor : css.rotulo}>{rotulo}</span>
      {children}
    </label>
  );
}
