import css from './ui.module.css';

type Props = { rotulo: string; ligado: boolean; onChange: (ligado: boolean) => void };

export function Toggle({ rotulo, ligado, onChange }: Props) {
  return (
    <label className={css.linhaToggle}>
      <span>{rotulo}</span>
      <input
        type="checkbox"
        role="switch"
        className={css.toggle}
        checked={ligado}
        onChange={(evento) => onChange(evento.target.checked)}
      />
    </label>
  );
}
