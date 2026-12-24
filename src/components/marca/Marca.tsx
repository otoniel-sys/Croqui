import css from './Marca.module.css';

/**
 * O marcador de evidência da perícia, com um olho no lugar do número, num quadro de 13 a 51.
 * É o mesmo desenho do ícone do app (`src-tauri/icons/croqui.svg`), sem o quadrado de fundo.
 */
export function DesenhoDoMarcador({ transform }: { transform?: string }) {
  return (
    <g className={css.marcador} transform={transform}>
      <path className={css.placa} d="M26.5 13H37.5L51 51H13Z" />
      <path className={css.base} d="M13 51H51L49.6 47H14.4Z" />
      <ellipse className={css.olho} cx="32" cy="35" rx="9" ry="5.6" />
      <circle className={css.pupila} cx="32" cy="35" r="2.6" />
    </g>
  );
}

/** O símbolo do Croqui sozinho. */
export function Simbolo() {
  return (
    <svg className={css.simbolo} viewBox="12 12 40 40" aria-hidden>
      <DesenhoDoMarcador />
    </svg>
  );
}

/** Símbolo e nome juntos: pequeno na barra de cima, grande na tela sem mapa. */
export function Marca({ grande = false }: { grande?: boolean }) {
  return (
    <span className={grande ? `${css.marca} ${css.grande}` : css.marca}>
      <Simbolo />
      <span className={css.nome}>Croqui</span>
    </span>
  );
}
