import { Campo } from './Campo';
import css from './ui.module.css';

type Props<T extends string> = {
  rotulo: string;
  valor: T;
  opcoes: readonly { valor: T; rotulo: string }[];
  onChange: (valor: T) => void;
};

export function Select<T extends string>({ rotulo, valor, opcoes, onChange }: Props<T>) {
  return (
    <Campo rotulo={rotulo}>
      <select
        className={css.entrada}
        value={valor}
        onChange={(evento) => {
          const escolhida = opcoes.find((opcao) => opcao.valor === evento.target.value);
          if (escolhida) onChange(escolhida.valor);
        }}
      >
        {opcoes.map((opcao) => (
          <option key={opcao.valor} value={opcao.valor}>
            {opcao.rotulo}
          </option>
        ))}
      </select>
    </Campo>
  );
}
