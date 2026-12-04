import type { ComponentProps } from 'react';
import css from './ui.module.css';

type Props = ComponentProps<'button'> & {
  variante?: 'primary' | 'secondary' | 'ghost' | 'danger';
  tamanho?: 'sm' | 'md';
};

export function Button({ variante = 'secondary', tamanho = 'md', className = '', ...resto }: Props) {
  return (
    <button
      type="button"
      className={`${css.botao} ${css[variante]} ${css[tamanho]} ${className}`}
      {...resto}
    />
  );
}
