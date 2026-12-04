import { useState } from 'react';
import { Campo } from './Campo';
import { interpretarNumero, type LimitesNumero } from './numero';
import css from './ui.module.css';

type Props = LimitesNumero & {
  rotulo: string;
  valor: number;
  passo?: number;
  onChange: (valor: number) => void;
};

export function NumberInput({ rotulo, valor, passo = 1, onChange, ...limites }: Props) {
  // Enquanto o usuário digita, guarda o texto; só aplica no Enter ou ao sair do campo.
  const [rascunho, setRascunho] = useState<string | null>(null);

  const aplicar = (texto: string) => {
    const novo = interpretarNumero(texto, limites);
    if (novo !== null && novo !== valor) onChange(novo);
    setRascunho(null);
  };

  const texto = rascunho ?? String(valor).replace('.', ',');

  return (
    <Campo rotulo={rotulo}>
      <input
        className={css.entrada}
        inputMode="decimal"
        value={texto}
        onChange={(evento) => setRascunho(evento.target.value)}
        onBlur={() => {
          if (rascunho !== null) aplicar(rascunho);
        }}
        onKeyDown={(evento) => {
          if (evento.key === 'Enter') aplicar(texto);
          // Esc com texto digitado só desfaz o texto; sem isso, fecharia a janela inteira.
          if (evento.key === 'Escape' && rascunho !== null) {
            evento.preventDefault();
            evento.stopPropagation();
            setRascunho(null);
          }
          if (evento.key === 'ArrowUp' || evento.key === 'ArrowDown') {
            evento.preventDefault();
            const base = interpretarNumero(texto, limites) ?? valor;
            const soma = base + (evento.key === 'ArrowUp' ? passo : -passo);
            aplicar(String(Number(soma.toFixed(4))));
          }
        }}
      />
    </Campo>
  );
}
