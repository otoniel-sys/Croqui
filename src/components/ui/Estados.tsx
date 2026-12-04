import type { ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { Button } from './Button';
import css from './ui.module.css';

type PropsVazio = { titulo: string; texto?: string; acao?: ReactNode };

export function EmptyState({ titulo, texto, acao }: PropsVazio) {
  return (
    <div className={css.estado}>
      <p className={css.estadoTitulo}>{titulo}</p>
      {texto && <p className={css.estadoTexto}>{texto}</p>}
      {acao}
    </div>
  );
}

type PropsErro = { titulo: string; texto: string; onTentarDeNovo: () => void };

export function ErrorState({ titulo, texto, onTentarDeNovo }: PropsErro) {
  return (
    <div className={css.estado} role="alert">
      <CircleAlert size={20} aria-hidden className={css.iconeErro} />
      <p className={css.estadoTitulo}>{titulo}</p>
      <p className={css.estadoTexto}>{texto}</p>
      <Button onClick={onTentarDeNovo}>Tentar de novo</Button>
    </div>
  );
}

/** Sem progresso, a barra anda sem parar. Com progresso (0 a 1), mostra a porcentagem. */
export function Loading({ texto, progresso }: { texto: string; progresso?: number }) {
  return (
    <div className={css.estado} role="status">
      <p className={css.estadoTexto}>
        {texto}
        {progresso !== undefined && ` ${Math.round(progresso * 100)}%`}
      </p>
      <progress className={css.progresso} value={progresso} max={1} />
    </div>
  );
}
