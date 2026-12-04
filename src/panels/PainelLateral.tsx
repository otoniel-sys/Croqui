import { useRef, type ReactNode } from 'react';
import { LARGURA_MAXIMA, LARGURA_MINIMA } from '../store/paineis';
import { useUiStore, type Lado } from '../store/uiStore';
import css from './PainelLateral.module.css';

const PASSO_TECLADO = 16;

export function PainelLateral({ lado, children }: { lado: Lado; children: ReactNode }) {
  const { aberto, largura } = useUiStore((estado) => estado.paineis[lado]);
  const redimensionar = useUiStore((estado) => estado.redimensionarPainel);
  const inicio = useRef<{ x: number; largura: number } | null>(null);
  const sentido = lado === 'esquerdo' ? 1 : -1;

  if (!aberto) return null;

  const soltar = () => {
    inicio.current = null;
  };

  return (
    <aside className={`${css.painel} ${css[lado]}`} style={{ width: largura }}>
      {children}
      <div
        className={css.alca}
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="Ajustar largura do painel"
        aria-valuenow={largura}
        aria-valuemin={LARGURA_MINIMA}
        aria-valuemax={LARGURA_MAXIMA}
        onPointerDown={(evento) => {
          evento.currentTarget.setPointerCapture(evento.pointerId);
          inicio.current = { x: evento.clientX, largura };
        }}
        onPointerMove={(evento) => {
          if (!inicio.current) return;
          redimensionar(lado, inicio.current.largura + (evento.clientX - inicio.current.x) * sentido);
        }}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        onKeyDown={(evento) => {
          if (evento.key === 'ArrowRight') redimensionar(lado, largura + PASSO_TECLADO * sentido);
          if (evento.key === 'ArrowLeft') redimensionar(lado, largura - PASSO_TECLADO * sentido);
        }}
      />
    </aside>
  );
}
