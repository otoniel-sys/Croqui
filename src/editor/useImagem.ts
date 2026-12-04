import { useEffect, useState } from 'react';
import { carregarImagem } from '../platform/imagens';

export type EstadoImagem =
  | { estado: 'carregando' }
  | { estado: 'pronta'; imagem: HTMLImageElement }
  | { estado: 'erro' };

type Resultado = { caminho: string } & ({ imagem: HTMLImageElement } | { erro: true });

/** Carrega a imagem de um caminho do disco para desenhar no canvas. */
export function useImagem(caminho: string): EstadoImagem {
  const [resultado, setResultado] = useState<Resultado | null>(null);

  useEffect(() => {
    let ativo = true;
    carregarImagem(caminho).then(
      (imagem) => ativo && setResultado({ caminho, imagem }),
      () => ativo && setResultado({ caminho, erro: true }),
    );
    return () => {
      ativo = false;
    };
  }, [caminho]);

  // Resultado de um caminho anterior ainda não vale para o atual.
  if (!resultado || resultado.caminho !== caminho) return { estado: 'carregando' };
  return 'imagem' in resultado ? { estado: 'pronta', imagem: resultado.imagem } : { estado: 'erro' };
}
