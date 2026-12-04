import { create } from 'zustand';
import type { Mapa } from '../model/esquema';
import { criarHistorico, desfazer, refazer, registrar, type Historico } from './historico';

type MapaStore = {
  /** `null` enquanto nenhum mapa estiver aberto. */
  historico: Historico<Mapa> | null;
  /** Conta quantos mapas foram abertos; o canvas usa para enquadrar cada mapa novo uma vez. */
  aberturas: number;
  abrirMapa: (mapa: Mapa) => void;
  /** Aplica uma operação de `model/operacoes` e grava um passo no histórico. */
  alterar: (operacao: (mapa: Mapa) => Mapa) => void;
  desfazer: () => void;
  refazer: () => void;
};

export const useMapaStore = create<MapaStore>()((set) => {
  const comHistorico = (mudar: (h: Historico<Mapa>) => Historico<Mapa>) =>
    set(({ historico }) => (historico ? { historico: mudar(historico) } : {}));

  return {
    historico: null,
    aberturas: 0,
    abrirMapa: (mapa) => set(({ aberturas }) => ({ historico: criarHistorico(mapa), aberturas: aberturas + 1 })),
    alterar: (operacao) => comHistorico((h) => registrar(h, operacao(h.presente))),
    desfazer: () => comHistorico(desfazer),
    refazer: () => comHistorico(refazer),
  };
});

/** O mapa aberto, ou `null`. */
export const useMapa = () => useMapaStore((estado) => estado.historico?.presente ?? null);
