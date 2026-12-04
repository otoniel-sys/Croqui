import type { LucideIcon } from 'lucide-react';
import { Tooltip } from './Tooltip';
import css from './ui.module.css';

type Props = {
  icone: LucideIcon;
  rotulo: string;
  atalho?: string;
  onClick?: () => void;
  desativado?: boolean;
  /** Só para botões que ligam e desligam. */
  ativo?: boolean;
};

export function IconButton({ icone: Icone, rotulo, atalho, onClick, desativado, ativo }: Props) {
  return (
    <Tooltip texto={rotulo} atalho={atalho}>
      <button
        type="button"
        className={css.botaoIcone}
        aria-label={rotulo}
        aria-pressed={ativo}
        // aria-disabled, e não disabled, para a dica continuar aparecendo.
        aria-disabled={desativado}
        onClick={desativado ? undefined : onClick}
      >
        <Icone size={16} aria-hidden />
      </button>
    </Tooltip>
  );
}
