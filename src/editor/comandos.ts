import {
  Copy, FilePlus2, FolderOpen, FolderPlus, Grid3x3, Maximize, MousePointer2, PanelLeft, PanelRight,
  Redo2, RefreshCw, RotateCcw, RotateCw, Save, SaveAll, ScanSearch, Settings, SquareDashed, Trash2, Undo2, WandSparkles,
  BringToFront, SendToBack, X, type LucideIcon,
} from 'lucide-react';
import type { Mapa } from '../model/esquema';
import { duplicar, enviarParaTras, excluir, trazerParaFrente } from '../model/operacoes';
import { escolherEAbrir, protegerAlteracoes, salvar, salvarComo } from '../projeto/acoes';
import { useBibliotecaStore } from '../store/bibliotecaStore';
import { useEditorStore } from '../store/editorStore';
import { useMapaStore } from '../store/mapaStore';
import { useUiStore } from '../store/uiStore';
import { girarMantendoEncaixe, selecaoValida } from './objetos';

/** Mapa aberto e seleção sem ids sumidos; `null` sem mapa ou sem nada selecionado. */
function selecaoAtual(): { mapa: Mapa; ids: string[] } | null {
  const mapa = useMapaStore.getState().historico?.presente;
  if (!mapa) return null;
  const ids = selecaoValida(mapa, useEditorStore.getState().selecao);
  return ids.length > 0 ? { mapa, ids } : null;
}

/** Aplica a operação aos selecionados, como um passo. Devolve `false` se não havia seleção. */
function naSelecao(operacao: (mapa: Mapa, ids: readonly string[]) => Mapa): boolean {
  const alvo = selecaoAtual();
  if (!alvo) return false;
  useMapaStore.getState().alterar((mapa) => operacao(mapa, alvo.ids));
  return true;
}

export type Comando = {
  rotulo: string;
  /** Sem atalho, o comando só aparece no menu. */
  atalho?: string;
  icone: LucideIcon;
  /** Sem esta função, o comando aparece desativado. */
  executar?: () => void;
  /** Se devolver `false`, o comando aparece desativado e o atalho não faz nada. */
  ativo?: () => boolean;
};

const geracaoDoMapa = () => useMapaStore.getState().historico?.presente.geracao ?? null;

/** Lista única de comandos: menus, barra de ferramentas e atalhos usam estes mesmos itens. */
export const COMANDOS = {
  novo: {
    rotulo: 'Novo mapa',
    atalho: 'Ctrl+N',
    icone: FilePlus2,
    executar: () => protegerAlteracoes(() => useUiStore.getState().abrirNovoMapa()),
  },
  abrir: {
    rotulo: 'Abrir mapa',
    atalho: 'Ctrl+O',
    icone: FolderOpen,
    executar: () => void escolherEAbrir(),
  },
  importarPasta: {
    rotulo: 'Importar pasta na biblioteca',
    atalho: 'Ctrl+I',
    icone: FolderPlus,
    // Importa na aba que está aberta na biblioteca.
    executar: () => {
      const biblioteca = useBibliotecaStore.getState();
      void biblioteca.importarPasta(biblioteca.filtro.categoria);
    },
  },
  salvar: { rotulo: 'Salvar', atalho: 'Ctrl+S', icone: Save, executar: () => void salvar() },
  salvarComo: {
    rotulo: 'Salvar como',
    atalho: 'Ctrl+Shift+S',
    icone: SaveAll,
    executar: () => void salvarComo(),
  },
  desfazer: {
    rotulo: 'Desfazer',
    atalho: 'Ctrl+Z',
    icone: Undo2,
    executar: () => useMapaStore.getState().desfazer(),
  },
  refazer: {
    rotulo: 'Refazer',
    atalho: 'Ctrl+Y',
    icone: Redo2,
    executar: () => useMapaStore.getState().refazer(),
  },
  duplicar: {
    rotulo: 'Duplicar',
    atalho: 'Ctrl+D',
    icone: Copy,
    executar: () => {
      const alvo = selecaoAtual();
      if (!alvo) return;
      const { mapa, novosIds } = duplicar(alvo.mapa, alvo.ids);
      useMapaStore.getState().alterar(() => mapa);
      useEditorStore.getState().selecionar(novosIds);
    },
  },
  excluir: {
    rotulo: 'Excluir',
    atalho: 'Del',
    icone: Trash2,
    executar: () => {
      if (!naSelecao(excluir)) return;
      useEditorStore.getState().selecionar([]);
    },
  },
  girarDireita: {
    rotulo: 'Girar para a direita',
    atalho: 'R',
    icone: RotateCw,
    executar: () => naSelecao((mapa, ids) => girarMantendoEncaixe(mapa, ids, 90)),
  },
  girarEsquerda: {
    rotulo: 'Girar para a esquerda',
    atalho: 'Shift+R',
    icone: RotateCcw,
    executar: () => naSelecao((mapa, ids) => girarMantendoEncaixe(mapa, ids, -90)),
  },
  paraTras: { rotulo: 'Enviar para trás', atalho: '[', icone: SendToBack, executar: () => naSelecao(enviarParaTras) },
  paraFrente: {
    rotulo: 'Trazer para frente',
    atalho: ']',
    icone: BringToFront,
    executar: () => naSelecao(trazerParaFrente),
  },
  limparSelecao: {
    rotulo: 'Limpar seleção',
    atalho: 'Esc',
    icone: X,
    // No meio de um arraste, Esc desiste do arraste; fora dele, limpa a seleção.
    executar: () => {
      const { historico, cancelarPrevia } = useMapaStore.getState();
      if (historico?.previaDesde) cancelarPrevia();
      else useEditorStore.getState().selecionar([]);
    },
  },
  selecionar: { rotulo: 'Selecionar', atalho: 'V', icone: MousePointer2 },
  nevoa: { rotulo: 'Névoa', atalho: 'F', icone: SquareDashed },
  grade: {
    rotulo: 'Mostrar ou ocultar grade',
    atalho: 'G',
    icone: Grid3x3,
    executar: () => useEditorStore.getState().alternarGrade(),
  },
  enquadrar: {
    rotulo: 'Enquadrar mapa',
    atalho: 'Ctrl+0',
    icone: Maximize,
    executar: () => useEditorStore.getState().enquadrarMapa(),
  },
  painelEsquerdo: {
    rotulo: 'Mostrar ou ocultar biblioteca',
    atalho: 'Ctrl+1',
    icone: PanelLeft,
    executar: () => useUiStore.getState().alternarPainel('esquerdo'),
  },
  painelDireito: {
    rotulo: 'Mostrar ou ocultar propriedades',
    atalho: 'Ctrl+2',
    icone: PanelRight,
    executar: () => useUiStore.getState().alternarPainel('direito'),
  },
  gerarMapa: {
    rotulo: 'Gerar mapa…',
    atalho: 'Ctrl+G',
    icone: WandSparkles,
    executar: () => protegerAlteracoes(() => useUiStore.getState().abrirGerarMapa()),
  },
  gerarDeNovo: {
    rotulo: 'Gerar de novo',
    icone: RefreshCw,
    ativo: () => geracaoDoMapa() !== null,
    executar: () => {
      const geracao = geracaoDoMapa();
      if (geracao) protegerAlteracoes(() => useUiStore.getState().abrirGerarMapa(geracao.descricao));
    },
  },
  lerBanco: {
    rotulo: 'Ler o banco com IA…',
    atalho: 'Ctrl+Shift+L',
    icone: ScanSearch,
    executar: () => useUiStore.getState().abrirLerBanco(),
  },
  configuracoesIa: {
    rotulo: 'Configurações de IA…',
    atalho: 'Ctrl+,',
    icone: Settings,
    executar: () => useUiStore.getState().abrirConfiguracoesIa(),
  },
} satisfies Record<string, Comando>;

export type ComandoId = keyof typeof COMANDOS;

export const comando = (id: ComandoId): Comando => COMANDOS[id];
