import type { ComponentProps } from 'react';
import { Campo } from './Campo';
import css from './ui.module.css';

type Props = ComponentProps<'input'> & { rotulo: string };

export function Input({ rotulo, ...resto }: Props) {
  return (
    <Campo rotulo={rotulo}>
      <input className={css.entrada} {...resto} />
    </Campo>
  );
}
