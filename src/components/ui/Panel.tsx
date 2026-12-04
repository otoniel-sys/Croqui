import type { ReactNode } from 'react';
import css from './ui.module.css';

type Props = { titulo: string; acoes?: ReactNode; children: ReactNode };

export function Panel({ titulo, acoes, children }: Props) {
  return (
    <section className={css.painel} aria-label={titulo}>
      <header className={css.painelTopo}>
        <h2 className={css.painelTitulo}>{titulo}</h2>
        {acoes}
      </header>
      <div className={css.painelCorpo}>{children}</div>
    </section>
  );
}
