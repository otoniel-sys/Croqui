/**
 * Cota das assinaturas, em %, e os avisos quando ela sobe. A consulta é feita ao programa oficial e
 * não gasta tokens. Sem resposta, a cota fica `null` (indisponível), nunca em 0%.
 */
import { create } from 'zustand';
import { NIVEIS, grupoDaCota, nivelDe, nomeDaCota, textoDoAviso, type NivelCota } from '../ia/cota';
import { cotaIa, type JanelaCota, type Provedor } from '../platform/ia';
import { useAvisoStore, type Aviso } from './avisoStore';
import { useBibliotecaStore } from './bibliotecaStore';

export type EstadoCota = { janelas: JanelaCota[] | null; atualizadaEm: number | null; buscando: boolean };

type CotaStore = {
  cotas: Partial<Record<Provedor, EstadoCota>>;
  /** Pergunta ao programa quanto já foi usado. `null` se não deu para saber. */
  atualizar: (provedor: Provedor) => Promise<JanelaCota[] | null>;
  /** Guarda a cota que veio junto com uma resposta da IA. */
  receber: (provedor: Provedor, janelas: JanelaCota[]) => void;
};

const TIPO_DO_AVISO: Record<Exclude<NivelCota, 'normal'>, Aviso['tipo']> = {
  informa: 'info',
  aviso: 'aviso',
  critico: 'aviso',
  esgotada: 'erro',
};
/** Queda, em pontos, que só acontece quando a janela renova; menos que isso é arredondamento. */
const QUEDA_DE_RENOVACAO = 5;

/** Maior uso já visto de cada janela, para avisar uma vez por nível. */
const maiorUso = new Map<string, number>();
/** Cota em uso de cada provedor: o Antigravity tem duas, conforme o modelo. */
const grupoEmUso = new Map<Provedor, string>();
const consultas = new Map<string, Promise<JanelaCota[] | null>>();

export const useCotaStore = create<CotaStore>()((set) => {
  const mudar = (provedor: Provedor, mudanca: Partial<EstadoCota>) =>
    set(({ cotas }) => {
      const atual = cotas[provedor] ?? { janelas: null, atualizadaEm: null, buscando: false };
      return { cotas: { ...cotas, [provedor]: { ...atual, ...mudanca } } };
    });

  /** Grupo do modelo em uso. Se mudou, os números e os avisos do grupo antigo não valem mais. */
  const conferirGrupo = (provedor: Provedor): string => {
    const grupo = grupoDaCota(provedor, useBibliotecaStore.getState().modeloDe(provedor));
    if (grupoEmUso.get(provedor) !== grupo) {
      grupoEmUso.set(provedor, grupo);
      maiorUso.delete(`${provedor}:sessao`);
      maiorUso.delete(`${provedor}:semana`);
      mudar(provedor, { janelas: null, atualizadaEm: null });
    }
    return grupo;
  };

  const avisarSeSubiu = (provedor: Provedor, grupo: string, janela: JanelaCota) => {
    const chave = `${provedor}:${janela.janela}`;
    const antes = maiorUso.get(chave) ?? 0;
    const renovou = janela.usado < antes - QUEDA_DE_RENOVACAO;
    const base = renovou ? 0 : antes;
    maiorUso.set(chave, Math.max(base, janela.usado));
    const nivel = nivelDe(janela.usado);
    if (nivel === 'normal' || NIVEIS.indexOf(nivel) <= NIVEIS.indexOf(nivelDe(base))) return;
    useAvisoStore.getState().avisar(TIPO_DO_AVISO[nivel], textoDoAviso(nomeDaCota(grupo), janela, new Date()));
  };

  const guardar = (provedor: Provedor, grupo: string, janelas: JanelaCota[]) => {
    mudar(provedor, { janelas, atualizadaEm: Date.now(), buscando: false });
    for (const janela of janelas) avisarSeSubiu(provedor, grupo, janela);
  };

  const consultar = async (provedor: Provedor, modelo: string, grupo: string) => {
    mudar(provedor, { buscando: true });
    const janelas = await cotaIa(provedor, modelo).catch(() => null);
    // O modelo pode ter mudado para um de outra cota enquanto o programa respondia.
    if (grupoEmUso.get(provedor) !== grupo) return janelas;
    if (janelas) guardar(provedor, grupo, janelas);
    else mudar(provedor, { janelas: null, atualizadaEm: Date.now(), buscando: false });
    return janelas;
  };

  return {
    cotas: {},

    atualizar: (provedor) => {
      const modelo = useBibliotecaStore.getState().modeloDe(provedor);
      if (!modelo) return Promise.resolve(null);
      const grupo = conferirGrupo(provedor);
      const chave = `${provedor}:${grupo}`;
      const emAndamento = consultas.get(chave);
      if (emAndamento) return emAndamento;
      const consulta = consultar(provedor, modelo, grupo).finally(() => consultas.delete(chave));
      consultas.set(chave, consulta);
      return consulta;
    },

    receber: (provedor, janelas) => guardar(provedor, conferirGrupo(provedor), janelas),
  };
});
