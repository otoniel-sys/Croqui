import { create } from 'zustand';
import { enquadrar, type Camera, type Tamanho } from '../editor/camera';
import { useMapaStore } from './mapaStore';

/** Estado da tela do editor. Nada disto vai para o arquivo do mapa. */
type EditorStore = {
  camera: Camera;
  /** Tamanho do canvas na tela, em pixels. */
  tela: Tamanho;
  gradeVisivel: boolean;
  /** Quadrado embaixo do mouse, contado do zero, ou `null` fora do mapa. */
  quadradoMouse: { coluna: number; linha: number } | null;
  /** Ids dos objetos selecionados. Pode ter ids que sumiram (desfazer): leia com `selecaoValida`. */
  selecao: string[];
  /** Camada onde entram os props novos. Leia com `camadaAtivaValida`. */
  camadaAtiva: string | null;
  definirCamera: (camera: Camera) => void;
  definirTela: (tela: Tamanho) => void;
  definirQuadradoMouse: (quadrado: { coluna: number; linha: number } | null) => void;
  alternarGrade: () => void;
  selecionar: (ids: string[]) => void;
  definirCamadaAtiva: (id: string) => void;
  /** Mostra o mapa aberto inteiro. */
  enquadrarMapa: () => void;
};

export const useEditorStore = create<EditorStore>()((set, get) => ({
  camera: { x: 0, y: 0, zoom: 1 },
  tela: { largura: 0, altura: 0 },
  gradeVisivel: true,
  quadradoMouse: null,
  selecao: [],
  camadaAtiva: null,
  definirCamera: (camera) => set({ camera }),
  definirTela: (tela) => set({ tela }),
  definirQuadradoMouse: (quadrado) => {
    const atual = get().quadradoMouse;
    if (atual?.coluna === quadrado?.coluna && atual?.linha === quadrado?.linha) return;
    set({ quadradoMouse: quadrado });
  },
  alternarGrade: () => set(({ gradeVisivel }) => ({ gradeVisivel: !gradeVisivel })),
  selecionar: (ids) => set({ selecao: ids }),
  definirCamadaAtiva: (id) => set({ camadaAtiva: id }),
  enquadrarMapa: () => {
    const mapa = useMapaStore.getState().historico?.presente;
    const { tela } = get();
    if (!mapa || tela.largura === 0) return;
    const { colunas, linhas, pxPorQuadrado } = mapa.grid;
    set({ camera: enquadrar({ largura: colunas * pxPorQuadrado, altura: linhas * pxPorQuadrado }, tela) });
  },
}));
