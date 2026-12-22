import { useEffect, useRef, type ReactNode } from 'react';
import css from './ui.module.css';

type Props = {
  titulo: string;
  onFechar: () => void;
  acoes: ReactNode;
  children: ReactNode;
  /** Janela grande, para telas com um mapa (Rever leitura). */
  larga?: boolean;
};

/** Monte o componente para abrir e desmonte para fechar. */
export function Modal({ titulo, onFechar, acoes, children, larga = false }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialogo = ref.current;
    dialogo?.showModal();
    return () => dialogo?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={larga ? `${css.modal} ${css.modalLarga}` : css.modal}
      aria-label={titulo}
      onCancel={(evento) => {
        evento.preventDefault();
        onFechar();
      }}
    >
      <h2 className={css.modalTitulo}>{titulo}</h2>
      <div className={css.modalCorpo}>{children}</div>
      <footer className={css.modalAcoes}>{acoes}</footer>
    </dialog>
  );
}
