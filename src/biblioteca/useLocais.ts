import { useMemo } from 'react';
import { useBibliotecaStore } from '../store/bibliotecaStore';
import { agruparLocais, type Local } from './locais';

/** Locais das pastas de mapas já carregadas na biblioteca. */
export function useLocais(): Local[] {
  const conteudo = useBibliotecaStore((estado) => estado.conteudo);
  return useMemo(() => {
    const mapas = Object.values(conteudo).flatMap((estado) =>
      estado.estado === 'pronta' ? estado.itens.filter((item) => item.categoria === 'mapas') : [],
    );
    return agruparLocais(mapas);
  }, [conteudo]);
}
