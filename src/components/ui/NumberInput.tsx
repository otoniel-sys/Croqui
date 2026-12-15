import { Campo } from './Campo';
import { interpretarNumero, type LimitesNumero } from './numero';
import css from './ui.module.css';
import { useRascunho } from './useRascunho';

type Props = LimitesNumero & {
  rotulo: string;
  valor: number;
  passo?: number;
  onChange: (valor: number) => void;
};

export function NumberInput({ rotulo, valor, passo = 1, onChange, ...limites }: Props) {
  // Enquanto o usuário digita, guarda o texto; só aplica no Enter, ao sair do campo ou se ele sumir.
  const { rascunho, mudar, confirmar, descartar } = useRascunho((texto) => {
    const novo = interpretarNumero(texto, limites);
    if (novo !== null && novo !== valor) onChange(novo);
  });

  const texto = rascunho ?? String(valor).replace('.', ',');

  return (
    <Campo rotulo={rotulo}>
      <input
        className={css.entrada}
        inputMode="decimal"
        value={texto}
        onChange={(evento) => mudar(evento.target.value)}
        onBlur={() => confirmar()}
        onKeyDown={(evento) => {
          if (evento.key === 'Enter') confirmar(texto);
          // Esc com texto digitado só desfaz o texto; sem isso, fecharia a janela inteira.
          if (evento.key === 'Escape' && rascunho !== null) {
            evento.preventDefault();
            evento.stopPropagation();
            descartar();
          }
          if (evento.key === 'ArrowUp' || evento.key === 'ArrowDown') {
            evento.preventDefault();
            const base = interpretarNumero(texto, limites) ?? valor;
            const soma = base + (evento.key === 'ArrowUp' ? passo : -passo);
            confirmar(String(Number(soma.toFixed(4))));
          }
        }}
      />
    </Campo>
  );
}
