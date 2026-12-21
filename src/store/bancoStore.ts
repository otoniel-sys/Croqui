/**
 * Leituras do banco: as que estão em `banco.json` e a fila que manda a IA ler os locais, um por
 * vez. O que já foi lido é salvo na hora, então parar ou fechar no meio não perde nada.
 */
import { create } from 'zustand';
import type { Local } from '../biblioteca/locais';
import { esquemaLeitura, lerRespostaLeitura, montarPedidoLeitura, type LeituraMapa } from '../gerador/leitura';
import { lerBanco, salvarLeitura } from '../platform/banco';
import { conexaoDe } from '../ia/conexao';
import { eErroIa, pedirIa, type Conexao, type Provedor } from '../platform/ia';
import { mensagemDe, useAvisoStore } from './avisoStore';
import { useBibliotecaStore } from './bibliotecaStore';

export type ProgressoLeitura = { total: number; feitos: number; atual: string | null; parando: boolean };

type BancoStore = {
  /** Só as leituras válidas pelo `esquemaLeitura`, pelo id do local. */
  leituras: Record<string, LeituraMapa>;
  carregado: boolean;
  /** Mensagem, se `banco.json` existe mas não abriu. Enquanto houver, nada é lido: as leituras feitas seriam pagas de novo. */
  erroAoCarregar: string | null;
  /** Id do local → mensagem do último erro. Só na memória. */
  erros: Record<string, string>;
  /** `null` quando nenhuma leitura está rodando. */
  progresso: ProgressoLeitura | null;
  carregar: () => Promise<void>;
  lerLocais: (locais: Local[]) => Promise<void>;
  parar: () => void;
};

const avisar = (tipo: 'sucesso' | 'erro', texto: string) => useAvisoStore.getState().avisar(tipo, texto);

const locaisLidos = (n: number) => (n === 1 ? '1 local lido' : `${n} locais lidos`);

function semChave<T>(registro: Record<string, T>, chave: string): Record<string, T> {
  return Object.fromEntries(Object.entries(registro).filter(([id]) => id !== chave));
}

export function naoLidos(locais: Local[], leituras: Record<string, LeituraMapa>): Local[] {
  return locais.filter((local) => !Object.hasOwn(leituras, local.id));
}

export const useBancoStore = create<BancoStore>()((set, get) => {
  const registrarErro = (id: string, mensagem: string) => set(({ erros }) => ({ erros: { ...erros, [id]: mensagem } }));
  const mudarProgresso = (mudanca: Partial<ProgressoLeitura>) =>
    set(({ progresso }) => ({ progresso: progresso && { ...progresso, ...mudanca } }));

  /** Lê um local. `interromper`: a fila deve parar (chave recusada, limite de uso ou não deu para gravar). */
  async function lerUm(local: Local, provedor: Provedor, modelo: string, conexao: Conexao) {
    try {
      const resposta = await pedirIa(montarPedidoLeitura(local, provedor, modelo, conexao));
      const resultado = lerRespostaLeitura(resposta.texto, local, { provedor, modelo, conexao, agora: Date.now() });
      if ('erro' in resultado) {
        registrarErro(local.id, resultado.erro);
        return { lido: false, interromper: false };
      }
      try {
        await salvarLeitura(local.id, resultado.leitura);
      } catch (erro) {
        // Se não grava, cada local seguinte seria pago e perdido.
        const mensagem = mensagemDe(erro);
        registrarErro(local.id, mensagem);
        avisar('erro', mensagem);
        return { lido: false, interromper: true };
      }
      set(({ leituras, erros }) => ({
        leituras: { ...leituras, [local.id]: resultado.leitura },
        erros: semChave(erros, local.id),
      }));
      return { lido: true, interromper: false };
    } catch (erro) {
      const mensagem = eErroIa(erro) ? erro.mensagem : mensagemDe(erro);
      registrarErro(local.id, mensagem);
      const interromper = eErroIa(erro) && (erro.tipo === 'chave' || erro.tipo === 'limite');
      if (interromper) avisar('erro', mensagem);
      return { lido: false, interromper };
    }
  }

  return {
    leituras: {},
    carregado: false,
    erroAoCarregar: null,
    erros: {},
    progresso: null,

    carregar: async () => {
      try {
        const banco = await lerBanco();
        const leituras: Record<string, LeituraMapa> = {};
        for (const [id, valor] of Object.entries(banco.leituras)) {
          const lida = esquemaLeitura.safeParse(valor);
          if (lida.success) leituras[id] = lida.data;
        }
        set({ leituras, carregado: true, erroAoCarregar: null });
      } catch (erro) {
        const mensagem = mensagemDe(erro);
        avisar('erro', `Não foi possível ler as leituras do banco. ${mensagem}`);
        set({ carregado: true, erroAoCarregar: mensagem });
      }
    },

    lerLocais: async (locais) => {
      const { ia, modeloDe } = useBibliotecaStore.getState();
      const provedor = ia.provedor;
      const modelo = provedor ? modeloDe(provedor) : null;
      if (!provedor || !modelo) {
        avisar('erro', 'Escolha o provedor e o modelo em Configurações de IA.');
        return;
      }
      if (get().progresso) return;
      const conexao = conexaoDe(ia, provedor);
      if (!get().carregado || get().erroAoCarregar !== null) {
        avisar('erro', 'As leituras já feitas ainda não abriram. Tente de novo em Ler o banco.');
        return;
      }

      set({ progresso: { total: locais.length, feitos: 0, atual: null, parando: false } });
      let lidos = 0;
      let comErro = 0;
      let interrompida = false;
      for (const local of locais) {
        if (get().progresso?.parando) break;
        mudarProgresso({ atual: local.nome });
        const { lido, interromper } = await lerUm(local, provedor, modelo, conexao);
        if (lido) lidos++;
        else comErro++;
        mudarProgresso({ feitos: lidos + comErro });
        if (interromper) {
          interrompida = true;
          break;
        }
      }

      const parada = interrompida || get().progresso?.parando === true;
      if (parada) {
        if (!interrompida || lidos > 0) avisar('sucesso', `Leitura parada: ${locaisLidos(lidos)}.`);
      } else if (comErro > 0) {
        avisar('erro', `${lidos} ${lidos === 1 ? 'lido' : 'lidos'}, ${comErro} com erro`);
      } else {
        avisar('sucesso', locaisLidos(lidos));
      }
      set({ progresso: null });
    },

    parar: () => mudarProgresso({ parando: true }),
  };
});
