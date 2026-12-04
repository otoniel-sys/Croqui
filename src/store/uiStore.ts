import { create } from 'zustand';
import { LARGURA_PADRAO, limitarLargura } from './paineis';

export type Lado = 'esquerdo' | 'direito';
type EstadoPainel = { aberto: boolean; largura: number };

type UiStore = {
  paineis: Record<Lado, EstadoPainel>;
  alternarPainel: (lado: Lado) => void;
  redimensionarPainel: (lado: Lado, largura: number) => void;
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
    alternarPainel: (lado) => atualizar(lado, (painel) => ({ aberto: !painel.aberto })),
    redimensionarPainel: (lado, largura) =>
      atualizar(lado, () => ({ largura: limitarLargura(largura) })),
  };
});
