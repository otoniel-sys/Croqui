import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { caberNaTela } from './posicao';
import css from './ui.module.css';

const ESPERA_MS = 400;
const FOLGA = 6;

type Props = { texto: string; atalho?: string; children: ReactNode };

export function Tooltip({ texto, atalho, children }: Props) {
  const [alvo, setAlvo] = useState<DOMRect | null>(null);
  const timer = useRef<number>(undefined);
  const balao = useRef<HTMLDivElement>(null);

  const esconder = () => {
    window.clearTimeout(timer.current);
    setAlvo(null);
  };

  const mostrar = (elemento: Element) => {
    window.clearTimeout(timer.current);
    const retangulo = elemento.getBoundingClientRect();
    timer.current = window.setTimeout(() => setAlvo(retangulo), ESPERA_MS);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useLayoutEffect(() => {
    if (!alvo || !balao.current) return;
    const { width, height } = balao.current.getBoundingClientRect();
    const abaixo = alvo.bottom + FOLGA;
    const cabeAbaixo = abaixo + height <= window.innerHeight;
    caberNaTela(
      balao.current,
      alvo.left + alvo.width / 2 - width / 2,
      cabeAbaixo ? abaixo : alvo.top - FOLGA - height,
    );
  }, [alvo]);

  return (
    <span
      className={css.envelopeDica}
      onPointerEnter={(evento) => mostrar(evento.currentTarget)}
      onPointerLeave={esconder}
      onPointerDown={esconder}
      onFocus={(evento) => {
        if (evento.target.matches(':focus-visible')) mostrar(evento.currentTarget);
      }}
      onBlur={esconder}
    >
      {children}
      {alvo &&
        createPortal(
          <div ref={balao} role="tooltip" className={css.dica}>
            {texto}
            {atalho && <kbd className={css.tecla}>{atalho}</kbd>}
          </div>,
          document.body,
        )}
    </span>
  );
}
