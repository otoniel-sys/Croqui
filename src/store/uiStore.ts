import { create } from 'zustand';
import { LARGURA_PADRAO, limitarLargura } from './paineis';

export type Lado = 'esquerdo' | 'direito';
type EstadoPainel = { aberto: boolean; largura: number };
/**
 * Janela aberta por cima do editor.
 * - `novoMapa`: `imagem` é o caminho de um mapa da biblioteca que já entra como fundo.
 * - `alteracoesNaoSalvas`: `continuar` é o que o usuário pediu (abrir, criar, fechar).
 * - `configuracoesIa`: chaves, provedor e modelos.
 * - `lerBanco`: confirmação e progresso da leitura dos mapas pela IA.
 * - `reverLeitura`: conferir e corrigir a ocupação que a IA leu num local.
 * - `gerarMapa`: descrição da cena para a IA; `descricao` já vem preenchida em Gerar de novo.
 */
export type Dialogo =
  | { tipo: 'novoMapa'; imagem: string | null }
  | { tipo: 'alteracoesNaoSalvas'; continuar: () => void }
  | { tipo: 'configuracoesIa' }
  | { tipo: 'lerBanco' }
  | { tipo: 'gerarMapa'; descricao: string }
  | { tipo: 'reverLeitura'; localId: string };

type UiStore = {
  paineis: Record<Lado, EstadoPainel>;
  /** Janela aberta por cima do editor, ou `null`. */
  dialogo: Dialogo | null;
  alternarPainel: (lado: Lado) => void;
  redimensionarPainel: (lado: Lado, largura: number) => void;
  abrirNovoMapa: (imagem?: string) => void;
  abrirAlteracoesNaoSalvas: (continuar: () => void) => void;
  abrirConfiguracoesIa: () => void;
  abrirLerBanco: () => void;
  abrirGerarMapa: (descricao?: string) => void;
  abrirReverLeitura: (localId: string) => void;
  fecharDialogo: () => void;
};

export const useUiStore = create<UiStore>()((set) => {
  const atualizar = (lado: Lado, mudanca: (painel: EstadoPainel) => Partial<EstadoPainel>) =>
    set(({ paineis }) => ({
      paineis: { ...paineis, [lado]: { ...paineis[lado], ...mudanca(paineis[lado]) } },
    }));

  return {
    paineis: {
      esquerdo: { aberto: true, largura: LARGURA_PADRAO },
      direito: { aberto: true, largura: LARGURA_PADRAO },
    },
    dialogo: null,
    abrirNovoMapa: (imagem) => set({ dialogo: { tipo: 'novoMapa', imagem: imagem ?? null } }),
    abrirAlteracoesNaoSalvas: (continuar) => set({ dialogo: { tipo: 'alteracoesNaoSalvas', continuar } }),
    abrirConfiguracoesIa: () => set({ dialogo: { tipo: 'configuracoesIa' } }),
    abrirLerBanco: () => set({ dialogo: { tipo: 'lerBanco' } }),
    abrirGerarMapa: (descricao = '') => set({ dialogo: { tipo: 'gerarMapa', descricao } }),
    abrirReverLeitura: (localId) => set({ dialogo: { tipo: 'reverLeitura', localId } }),
    fecharDialogo: () => set({ dialogo: null }),
    alternarPainel: (lado) => atualizar(lado, (painel) => ({ aberto: !painel.aberto })),
    redimensionarPainel: (lado, largura) =>
      atualizar(lado, () => ({ largura: limitarLargura(largura) })),
  };
});
