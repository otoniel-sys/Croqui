import { Campo } from './Campo';
import css from './ui.module.css';

type Props = { rotulo: string; valor: string; onChange: (cor: string) => void };

/** Escolha de cor. O valor é sempre `#rrggbb`. */
export function ColorInput({ rotulo, valor, onChange }: Props) {
  return (
    <Campo rotulo={rotulo}>
      <input
        type="color"
        className={`${css.entrada} ${css.entradaCor}`}
        value={valor}
        onChange={(evento) => onChange(evento.target.value)}
      />
    </Campo>
  );
}
