import { useEffect } from 'react';
import { combinaAtalho } from './atalho';
import { COMANDOS, type Comando } from './comandos';

const LISTA: Comando[] = Object.values(COMANDOS);

/** Atalhos não valem enquanto o usuário digita num campo ou com uma janela aberta. */
export function atalhosBloqueados(evento: KeyboardEvent): boolean {
  const alvo = evento.target;
  const digitando =
    alvo instanceof HTMLElement && (alvo.isContentEditable || alvo.matches('input, textarea, select'));
  return digitando || document.querySelector('dialog[open]') !== null;
}

export function useAtalhos() {
  useEffect(() => {
    const aoApertar = (evento: KeyboardEvent) => {
      if (atalhosBloqueados(evento)) return;

      const encontrado = LISTA.find((item) => item.atalho && combinaAtalho(evento, item.atalho));
      if (!encontrado || encontrado.ativo?.() === false) return;

      // Impede o navegador interno de usar a mesma tecla (ex.: Ctrl+O, Ctrl+S).
      evento.preventDefault();
      encontrado.executar?.();
    };

    window.addEventListener('keydown', aoApertar);
    return () => window.removeEventListener('keydown', aoApertar);
  }, []);
}
