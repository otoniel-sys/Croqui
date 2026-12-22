/**
 * Leituras do banco: as que estão em `banco.json` e a fila que manda a IA ler os locais, um por
 * vez. O que já foi lido é salvo na hora, então parar ou fechar no meio não perde nada.
 */
import { create } from 'zustand';
import type { Local } from '../biblioteca/locais';
import { esquemaLeitura, leituraDoLocal, lerRespostaLeitura, montarPedidoLeitura, type LeituraMapa } from '../gerador/leitura';
import { lerBanco, salvarLeitura } from '../platform/banco';
import { conexaoDe } from '../ia/conexao';
import { gastoDaSessao, nivelDe, nomeDaCota, grupoDaCota, piorJanela, textoDoAviso, type NivelCota } from '../ia/cota';
import { recusaDoLogin } from '../ia/programas';
import { eErroIa, pedirIa, situacaoAssinatura, type Conexao, type JanelaCota, type Provedor } from '../platform/ia';
import { mensagemDe, useAvisoStore } from './avisoStore';
import { useBibliotecaStore } from './bibliotecaStore';
import { useCotaStore } from './cotaStore';
import { useUiStore } from './uiStore';

export type ProgressoLeitura = {
  total: number;
  feitos: number;
  atual: string | null;
  /** Quando começou o local atual, em milissegundos. */
  inicioDoAtual: number | null;
  /** Motivo da pausa: a fila espera `continuar` ou `parar`. */
  pausa: string | null;
  parando: boolean;
};

/** Erros seguidos que param a fila: algo está errado com todos, e cada um gasta. */
const ERROS_SEGUIDOS = 3;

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
  /** % da sessão que a última leitura gastou; `null` se não deu para saber. */
  ultimoGasto: number | null;
  /** Por que a última leitura parou sozinha; `null` se foi até o fim ou se o usuário parou. */
  motivoDaParada: string | null;
  /** Locais da última leitura, para mostrar o resultado mesmo se a janela foi fechada no meio. */
  ultimaLeitura: Local[] | null;
  esquecerResultado: () => void;
  carregar: () => Promise<void>;
  /**
   * - `aceitaLoginDesconhecido`: o usuário já disse que quer ler mesmo sem confirmar que o login é do plano.
   * - `avisadoDaCota`: a confirmação já mostrou que a cota passou de 90%, então não pergunta de novo.
   */
  lerLocais: (
    locais: Local[],
    opcoes?: { aceitaLoginDesconhecido?: boolean; avisadoDaCota?: boolean },
  ) => Promise<void>;
  /** Segue depois da pausa. */
  continuar: () => void;
  parar: () => void;
  /** Grava a ocupação corrigida pelo usuário. Rejeita se ela não tem o tamanho da grade. */
  revisarLeitura: (id: string, ocupacao: string[]) => Promise<void>;
};

const avisar = (tipo: 'sucesso' | 'erro', texto: string) => useAvisoStore.getState().avisar(tipo, texto);

const locaisLidos = (n: number) => (n === 1 ? '1 local lido' : `${n} locais lidos`);

function semChave<T>(registro: Record<string, T>, chave: string): Record<string, T> {
  return Object.fromEntries(Object.entries(registro).filter(([id]) => id !== chave));
}

export function naoLidos(locais: Local[], leituras: Record<string, LeituraMapa>): Local[] {
  return locais.filter((local) => leituraDoLocal(local, leituras) === null);
}

const nivelDaPior = (cota: JanelaCota[] | null): NivelCota => nivelDe((cota && piorJanela(cota)?.usado) ?? 0);

export const useBancoStore = create<BancoStore>()((set, get) => {
  const registrarErro = (id: string, mensagem: string) => set(({ erros }) => ({ erros: { ...erros, [id]: mensagem } }));
  const mudarProgresso = (mudanca: Partial<ProgressoLeitura>) =>
    set(({ progresso }) => ({ progresso: progresso && { ...progresso, ...mudanca } }));

  /** A leitura não pode seguir. O motivo também aparece na janela Ler o banco. */
  const explicarParada = (motivo: string) => {
    avisar('erro', motivo);
    set({ motivoDaParada: motivo });
  };

  /** Acorda a fila que está esperando na pausa. */
  let acordar: (() => void) | null = null;

  const pausar = (motivo: string) => {
    mudarProgresso({ pausa: motivo, atual: null, inicioDoAtual: null });
    const pararDeObservar = perguntarQuandoDer();
    return new Promise<void>((resolver) => {
      acordar = () => {
        pararDeObservar();
        resolver();
      };
    });
  };

  /**
   * Abre Ler o banco para o usuário ver a pausa: com a janela fechada, a leitura ficaria parada sem
   * ninguém saber. Outra janela aberta não é trocada; a pergunta espera ela fechar.
   */
  const perguntarQuandoDer = (): (() => void) => {
    const { dialogo, abrirLerBanco } = useUiStore.getState();
    if (!dialogo) abrirLerBanco();
    if (!dialogo || dialogo.tipo === 'lerBanco') return () => {};
    const parar = useUiStore.subscribe((ui) => {
      if (ui.dialogo?.tipo === 'lerBanco') parar();
      if (ui.dialogo) return;
      // Uma janela pode fechar só para dar lugar a outra: confere no instante seguinte.
      setTimeout(() => {
        if (get().progresso?.pausa && !useUiStore.getState().dialogo) abrirLerBanco();
      });
    });
    return parar;
  };
  const acordarFila = () => {
    acordar?.();
    acordar = null;
  };

  /** Cota depois de um local: a que veio na resposta ou, sem ela, a que o programa informa. */
  const cotaDepoisDeLer = async (provedor: Provedor, daResposta: JanelaCota[] | null) => {
    if (!daResposta) return useCotaStore.getState().atualizar(provedor);
    useCotaStore.getState().receber(provedor, daResposta);
    return daResposta;
  };

  /** Lê um local. `interromper`: a fila deve parar (chave recusada, limite de uso ou não deu para gravar). */
  async function lerUm(local: Local, provedor: Provedor, modelo: string, conexao: Conexao) {
    let cota: JanelaCota[] | null = null;
    try {
      const resposta = await pedirIa(montarPedidoLeitura(local, provedor, modelo, conexao));
      cota = resposta.cota;
      const resultado = lerRespostaLeitura(resposta.texto, local, { provedor, modelo, conexao, agora: Date.now() });
      if ('erro' in resultado) {
        registrarErro(local.id, resultado.erro);
        return { lido: false, interromper: false, cota };
      }
      try {
        await salvarLeitura(local.id, resultado.leitura);
      } catch (erro) {
        // Se não grava, cada local seguinte seria pago e perdido.
        const mensagem = mensagemDe(erro);
        registrarErro(local.id, mensagem);
        explicarParada(mensagem);
        return { lido: false, interromper: true, cota };
      }
      set(({ leituras, erros }) => ({
        leituras: { ...leituras, [local.id]: resultado.leitura },
        erros: semChave(erros, local.id),
      }));
      return { lido: true, interromper: false, cota };
    } catch (erro) {
      const mensagem = eErroIa(erro) ? erro.mensagem : mensagemDe(erro);
      registrarErro(local.id, mensagem);
      const interromper = eErroIa(erro) && (erro.tipo === 'chave' || erro.tipo === 'limite');
      if (interromper) explicarParada(mensagem);
      return { lido: false, interromper, cota };
    }
  }

  return {
    leituras: {},
    carregado: false,
    erroAoCarregar: null,
    erros: {},
    progresso: null,
    ultimoGasto: null,
    motivoDaParada: null,
    ultimaLeitura: null,

    esquecerResultado: () => set({ ultimaLeitura: null }),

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

    lerLocais: async (locais, { aceitaLoginDesconhecido = false, avisadoDaCota = false } = {}) => {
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

      const vazio = { feitos: 0, atual: null, inicioDoAtual: null, pausa: null, parando: false };
      set({
        progresso: { total: locais.length, ...vazio },
        ultimaLeitura: locais,
        ultimoGasto: null,
        motivoDaParada: null,
      });

      const assinatura = conexao === 'assinatura';
      const loginServe = async () => {
        const situacao = await situacaoAssinatura(provedor).catch(() => 'desconhecido' as const);
        const recusa = recusaDoLogin(provedor, situacao, aceitaLoginDesconhecido);
        if (recusa) explicarParada(recusa);
        return recusa === null;
      };
      if (assinatura && !(await loginServe())) {
        set({ progresso: null });
        return;
      }
      const cotaNoComeco = assinatura ? await useCotaStore.getState().atualizar(provedor) : null;
      let cota = cotaNoComeco;
      let podePausar = !(avisadoDaCota && nivelDaPior(cota) === 'critico');

      /** Antes de cada local: cota com folga (ou o OK do usuário) e login que não cobra por uso. */
      const podeLerOProximo = async (): Promise<boolean> => {
        const pior = cota && piorJanela(cota);
        const nivel = nivelDaPior(cota);
        if (pior && (nivel === 'critico' || nivel === 'esgotada')) {
          const texto = textoDoAviso(nomeDaCota(grupoDaCota(provedor, modelo)), pior, new Date());
          if (nivel === 'esgotada') {
            // O aviso na tela já saiu do cotaStore.
            set({ motivoDaParada: texto });
            return false;
          }
          if (podePausar) {
            podePausar = false;
            await pausar(texto);
          }
        }
        // O usuário pode ter trocado de conta no meio da fila. Conferir não gasta tokens.
        return get().progresso?.parando === true || loginServe();
      };

      let lidos = 0;
      let comErro = 0;
      let errosSeguidos = 0;
      let interrompida = false;
      for (const local of locais) {
        if (get().progresso?.parando) break;
        if (assinatura && !(await podeLerOProximo())) {
          interrompida = true;
          break;
        }
        // Parar na pausa, ou enquanto o login era conferido.
        if (get().progresso?.parando) break;
        mudarProgresso({ atual: local.nome, inicioDoAtual: Date.now() });
        const leitura = await lerUm(local, provedor, modelo, conexao);
        if (leitura.lido) lidos++;
        else comErro++;
        errosSeguidos = leitura.lido ? 0 : errosSeguidos + 1;
        mudarProgresso({ feitos: lidos + comErro });
        if (leitura.interromper) {
          interrompida = true;
          break;
        }
        if (assinatura) cota = await cotaDepoisDeLer(provedor, leitura.cota);
        if (lidos + comErro === locais.length) break;
        if (errosSeguidos === ERROS_SEGUIDOS) {
          explicarParada('Três locais seguidos deram erro. A leitura parou para não gastar à toa.');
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
      set({ progresso: null, ultimoGasto: gastoDaSessao(cotaNoComeco, cota) });
    },

    continuar: () => {
      mudarProgresso({ pausa: null });
      acordarFila();
    },

    parar: () => {
      mudarProgresso({ parando: true, pausa: null });
      acordarFila();
    },

    revisarLeitura: async (id, ocupacao) => {
      const leitura = get().leituras[id];
      if (!leitura) throw new Error('Esta leitura não existe mais. Leia o local de novo.');
      const { colunas, linhas } = leitura.grade;
      if (ocupacao.length !== linhas || ocupacao.some((linha) => linha.length !== colunas || /[^.#]/.test(linha))) {
        throw new Error(`A ocupação não tem o tamanho da grade (${colunas} × ${linhas}).`);
      }
      const revista: LeituraMapa = { ...leitura, ocupacao, revisadoEm: Date.now() };
      await salvarLeitura(id, revista);
      set(({ leituras }) => ({ leituras: { ...leituras, [id]: revista } }));
    },
  };
});
