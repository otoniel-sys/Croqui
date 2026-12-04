import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { caberNaTela } from './posicao';
import css from './ui.module.css';

export type ItemMenu =
  | { tipo: 'separador' }
  | { tipo: 'acao'; rotulo: string; atalho?: string; executar?: () => void };

type Props = {
  rotulo: string;
  x: number;
  y: number;
  itens: ItemMenu[];
  onFechar: () => void;
};

export function ContextMenu({ rotulo, x, y, itens, onFechar }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (ref.current) caberNaTela(ref.current, x, y);
  }, [x, y]);

  useEffect(() => {
    const focoAnterior = document.activeElement;
    ref.current?.focus();
    return () => {
      if (focoAnterior instanceof HTMLElement) focoAnterior.focus();
    };
  }, []);

  useEffect(() => {
    const aoClicarFora = (evento: PointerEvent) => {
      if (evento.target instanceof Node && !ref.current?.contains(evento.target)) onFechar();
    };
    window.addEventListener('pointerdown', aoClicarFora);
    window.addEventListener('blur', onFechar);
    return () => {
      window.removeEventListener('pointerdown', aoClicarFora);
      window.removeEventListener('blur', onFechar);
    };
  }, [onFechar]);

  const moverFoco = (passo: 1 | -1) => {
    const botoes = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const atual = botoes.findIndex((botao) => botao === document.activeElement);
    const inicio = atual === -1 && passo === -1 ? 0 : atual;
    botoes[(inicio + passo + botoes.length) % botoes.length]?.focus();
  };

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={rotulo}
      tabIndex={-1}
      className={css.menu}
      onContextMenu={(evento) => evento.preventDefault()}
      onKeyDown={(evento) => {
        // O menu aberto fica com o teclado; os atalhos do editor não disparam.
        evento.stopPropagation();
        if (evento.key === 'Escape' || evento.key === 'Tab') {
          evento.preventDefault();
          onFechar();
        }
        if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
          evento.preventDefault();
          moverFoco(evento.key === 'ArrowDown' ? 1 : -1);
        }
      }}
    >
      {itens.map((item, indice) =>
        item.tipo === 'separador' ? (
          <hr key={indice} className={css.menuSeparador} />
        ) : (
          <button
            key={indice}
            type="button"
            role="menuitem"
            className={css.menuItem}
            aria-disabled={!item.executar}
            onClick={() => {
              if (!item.executar) return;
              onFechar();
              item.executar();
            }}
          >
            {item.rotulo}
            {item.atalho && <kbd className={css.tecla}>{item.atalho}</kbd>}
          </button>
        ),
      )}
    </div>,
    document.body,
  );
}
