import type { ComponentProps } from 'react';
import { Campo } from './Campo';
import css from './ui.module.css';

type Props = ComponentProps<'input'> & { rotulo: string; rotuloOculto?: boolean };

export function Input({ rotulo, rotuloOculto, ...resto }: Props) {
  return (
    <Campo rotulo={rotulo} rotuloOculto={rotuloOculto}>
      <input className={css.entrada} {...resto} />
    </Campo>
  );
}
