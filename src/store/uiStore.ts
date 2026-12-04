import { create } from 'zustand';
import { LARGURA_PADRAO, limitarLargura } from './paineis';

export type Lado = 'esquerdo' | 'direito';
type EstadoPainel = { aberto: boolean; largura: number };
/** `imagem`: caminho de um mapa da biblioteca que já entra como fundo. */
export type Dialogo = { tipo: 'novoMapa'; imagem: string | null };

type UiStore = {
  paineis: Record<Lado, EstadoPainel>;
  /** Janela aberta por cima do editor, ou `null`. */
  dialogo: Dialogo | null;
  alternarPainel: (lado: Lado) => void;
  redimensionarPainel: (lado: Lado, largura: number) => void;
  abrirNovoMapa: (imagem?: string) => void;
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
    fecharDialogo: () => set({ dialogo: null }),
    alternarPainel: (lado) => atualizar(lado, (painel) => ({ aberto: !painel.aberto })),
    redimensionarPainel: (lado, largura) =>
      atualizar(lado, () => ({ largura: limitarLargura(largura) })),
  };
});
