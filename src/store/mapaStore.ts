import { create } from 'zustand';
import type { Mapa } from '../model/esquema';
import {
  cancelarPrevia,
  confirmarPrevia,
  criarHistorico,
  desfazer,
  previa,
  refazer,
  registrar,
  type Historico,
} from './historico';

type MapaStore = {
  /** `null` enquanto nenhum mapa estiver aberto. */
  historico: Historico<Mapa> | null;
  /** Caminho do `.mapa.json` aberto, ou `null` se o mapa nunca foi salvo. */
  arquivo: string | null;
  /**
   * O mapa como foi gravado por último (ou aberto). Há alterações quando o mapa atual é outro
   * objeto: desfazer até este ponto volta a "sem alterações".
   */
  salvo: Mapa | null;
  /** Conta quantos mapas foram abertos; o canvas usa para enquadrar cada mapa novo uma vez. */
  aberturas: number;
  /**
   * Abre um mapa. Sem `arquivo`, é um mapa novo, que só conta como não salvo depois de mudar; com
   * `naoSalvo`, já começa com alterações pendentes (o mapa gerado pela IA).
   */
  abrirMapa: (mapa: Mapa, arquivo?: string | null, opcoes?: { naoSalvo?: boolean }) => void;
  /** Registra que `mapa` foi gravado em `arquivo`. Mudanças feitas depois continuam pendentes. */
  marcarSalvo: (arquivo: string, mapa: Mapa) => void;
  /** Aplica uma operação de `model/operacoes` e grava um passo no histórico. */
  alterar: (operacao: (mapa: Mapa) => Mapa) => void;
  /**
   * Mostra o resultado de um gesto em andamento (arrastar) sem gravar passo. A operação recebe o
   * mapa de ANTES do gesto, então cada chamada descreve o gesto inteiro até ali.
   */
  previa: (operacao: (base: Mapa) => Mapa) => void;
  /** Grava o gesto em andamento como um passo só. */
  confirmarPrevia: () => void;
  /** Desiste do gesto em andamento (Esc). */
  cancelarPrevia: () => void;
  desfazer: () => void;
  refazer: () => void;
};

export const useMapaStore = create<MapaStore>()((set) => {
  const comHistorico = (mudar: (h: Historico<Mapa>) => Historico<Mapa>) =>
    set(({ historico }) => (historico ? { historico: mudar(historico) } : {}));

  return {
    historico: null,
    arquivo: null,
    salvo: null,
    aberturas: 0,
    abrirMapa: (mapa, arquivo = null, { naoSalvo = false } = {}) =>
      set(({ aberturas }) => ({
        historico: criarHistorico(mapa),
        arquivo,
        salvo: naoSalvo ? null : mapa,
        aberturas: aberturas + 1,
      })),
    marcarSalvo: (arquivo, mapa) => set({ arquivo, salvo: mapa }),
    alterar: (operacao) => comHistorico((h) => registrar(h, operacao(h.presente))),
    previa: (operacao) => comHistorico((h) => previa(h, operacao(h.previaDesde?.estado ?? h.presente))),
    confirmarPrevia: () => comHistorico(confirmarPrevia),
    cancelarPrevia: () => comHistorico(cancelarPrevia),
    desfazer: () => comHistorico(desfazer),
    refazer: () => comHistorico(refazer),
  };
});

/** O mapa aberto, ou `null`. */
export const useMapa = () => useMapaStore((estado) => estado.historico?.presente ?? null);

/** Há mudanças no mapa aberto que ainda não foram gravadas. */
export function temAlteracoes(estado: Pick<MapaStore, 'historico' | 'salvo'>): boolean {
  return estado.historico !== null && estado.historico.presente !== estado.salvo;
}

export const useTemAlteracoes = () => useMapaStore(temAlteracoes);
