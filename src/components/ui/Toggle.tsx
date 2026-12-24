import css from './ui.module.css';

type Props = { rotulo: string; ligado: boolean; desativado?: boolean; onChange: (ligado: boolean) => void };

export function Toggle({ rotulo, ligado, desativado = false, onChange }: Props) {
  return (
    <label className={css.linhaToggle}>
      <span>{rotulo}</span>
      <input
        type="checkbox"
        role="switch"
        className={css.toggle}
        checked={ligado}
        disabled={desativado}
        onChange={(evento) => onChange(evento.target.checked)}
      />
    </label>
  );
}
