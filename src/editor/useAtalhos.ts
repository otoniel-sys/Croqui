import { useEffect } from 'react';
import { combinaAtalho } from './atalho';
import { COMANDOS, type Comando } from './comandos';

const LISTA: Comando[] = Object.values(COMANDOS);

function estaDigitando(alvo: EventTarget | null): boolean {
  return (
    alvo instanceof HTMLElement &&
    (alvo.isContentEditable || alvo.matches('input, textarea, select'))
  );
}

export function useAtalhos() {
  useEffect(() => {
    const aoApertar = (evento: KeyboardEvent) => {
      const janelaAberta = document.querySelector('dialog[open]') !== null;
      if (janelaAberta || estaDigitando(evento.target)) return;

      const encontrado = LISTA.find((item) => combinaAtalho(evento, item.atalho));
      if (!encontrado) return;

      // Impede o navegador interno de usar a mesma tecla (ex.: Ctrl+O, Ctrl+S).
      evento.preventDefault();
      encontrado.executar?.();
    };

    window.addEventListener('keydown', aoApertar);
    return () => window.removeEventListener('keydown', aoApertar);
  }, []);
}
