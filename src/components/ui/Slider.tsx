import { Campo } from './Campo';
import css from './ui.module.css';

type Props = {
  rotulo: string;
  valor: number;
  min: number;
  max: number;
  passo?: number;
  onChange: (valor: number) => void;
  /** Chamado uma vez ao soltar: é quando o passo entra no desfazer. */
  onSoltar?: () => void;
};

export function Slider({ rotulo, valor, min, max, passo = 1, onChange, onSoltar }: Props) {
  return (
    <Campo rotulo={rotulo}>
      <input
        type="range"
        className={css.slider}
        value={valor}
        min={min}
        max={max}
        step={passo}
        onChange={(evento) => onChange(Number(evento.target.value))}
        onPointerUp={onSoltar}
        onKeyUp={onSoltar}
      />
    </Campo>
  );
}
