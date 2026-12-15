import { useEffect, useRef, useState } from 'react';

/**
 * Texto que o usuário está digitando num campo que só grava ao confirmar (Enter ou sair do campo).
 * Se o campo sumir antes disso (clicar em outro objeto troca o painel), o rascunho é gravado ao
 * desmontar. O rascunho também fica num ref, para nunca gravar duas vezes.
 */
export function useRascunho(gravar: (texto: string) => void) {
  const [rascunho, setRascunho] = useState<string | null>(null);
  const pendente = useRef<string | null>(null);
  const gravarAtual = useRef(gravar);

  useEffect(() => {
    gravarAtual.current = gravar;
  });

  useEffect(
    () => () => {
      const texto = pendente.current;
      pendente.current = null;
      if (texto !== null) gravarAtual.current(texto);
    },
    [],
  );

  const mudar = (texto: string | null) => {
    pendente.current = texto;
    setRascunho(texto);
  };

  /** Grava o texto (o rascunho, se não vier outro) e sai do modo de edição. */
  const confirmar = (texto: string | null = pendente.current) => {
    pendente.current = null;
    setRascunho(null);
    if (texto !== null) gravar(texto);
  };

  return { rascunho, mudar, confirmar, descartar: () => mudar(null) };
}
