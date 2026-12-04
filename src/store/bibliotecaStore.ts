import { create } from 'zustand';
import { ROTULO_CATEGORIA, adicionarPasta, criarItens, type Filtro, type ItemBiblioteca } from '../biblioteca/itens';
import {
  escolherPasta,
  lerConfig,
  listarImagens,
  salvarConfig,
  type Categoria,
  type PastaBiblioteca,
} from '../platform/biblioteca';
import { useAvisoStore } from './avisoStore';

export type EstadoPasta =
  | { estado: 'carregando' }
  | { estado: 'pronta'; itens: ItemBiblioteca[] }
  | { estado: 'erro'; mensagem: string };

type BibliotecaStore = {
  pastas: PastaBiblioteca[];
  /** Conteúdo de cada pasta, pelo caminho dela. */
  conteudo: Record<string, EstadoPasta>;
  /** Caminhos das imagens favoritas. */
  favoritos: ReadonlySet<string>;
  filtro: Filtro;
  /** Lê a configuração e carrega as pastas. Chamar de novo não faz nada. */
  iniciar: () => Promise<void>;
  importarPasta: (categoria: Categoria) => Promise<void>;
  carregarPasta: (caminho: string) => Promise<void>;
  removerPasta: (caminho: string) => void;
  alternarFavorito: (caminho: string) => void;
  definirFiltro: (mudanca: Partial<Filtro>) => void;
};

/** O Rust devolve o erro como texto; o resto chega como `Error`. */
function mensagemDe(erro: unknown): string {
  if (typeof erro === 'string') return erro;
  return erro instanceof Error ? erro.message : 'Erro desconhecido.';
}

const avisarErro = (texto: string) => useAvisoStore.getState().avisar('erro', texto);

let iniciada = false;

export const useBibliotecaStore = create<BibliotecaStore>()((set, get) => {
  const guardar = async () => {
    const { pastas, favoritos } = get();
    try {
      await salvarConfig({ versao: 1, pastas, favoritos: [...favoritos] });
    } catch {
      avisarErro('Não foi possível guardar a biblioteca.');
    }
  };

  const mudarConteudo = (caminho: string, estado: EstadoPasta) =>
    set(({ conteudo }) => ({ conteudo: { ...conteudo, [caminho]: estado } }));

  return {
    pastas: [],
    conteudo: {},
    favoritos: new Set(),
    filtro: { categoria: 'mapas', busca: '', soFavoritos: false },

    iniciar: async () => {
      if (iniciada) return;
      iniciada = true;
      try {
        const { config, aviso } = await lerConfig();
        if (aviso) avisarErro(aviso);
        set({ pastas: config.pastas, favoritos: new Set(config.favoritos) });
        await Promise.all(config.pastas.map((pasta) => get().carregarPasta(pasta.caminho)));
      } catch (erro) {
        avisarErro(`Não foi possível abrir a biblioteca. ${mensagemDe(erro)}`);
      }
    },

    importarPasta: async (categoria) => {
      let caminho: string | null;
      try {
        caminho = await escolherPasta(`Importar pasta de ${ROTULO_CATEGORIA[categoria].toLowerCase()}`);
      } catch {
        avisarErro('Não foi possível abrir a janela de pastas. Ela só funciona no app do Croqui.');
        return;
      }
      if (!caminho) return;

      const resultado = adicionarPasta(get().pastas, { caminho, categoria });
      if ('erro' in resultado) {
        avisarErro(resultado.erro);
        return;
      }
      set(({ filtro }) => ({ pastas: resultado.pastas, filtro: { ...filtro, categoria } }));
      void guardar();
      await get().carregarPasta(caminho);
    },

    carregarPasta: async (caminho) => {
      const pasta = get().pastas.find((p) => p.caminho === caminho);
      if (!pasta) return;
      mudarConteudo(caminho, { estado: 'carregando' });
      try {
        const imagens = await listarImagens(caminho);
        // A pasta pode ter sido removida enquanto era lida.
        if (!get().pastas.some((p) => p.caminho === caminho)) return;
        mudarConteudo(caminho, { estado: 'pronta', itens: criarItens(pasta, imagens) });
      } catch (erro) {
        mudarConteudo(caminho, { estado: 'erro', mensagem: mensagemDe(erro) });
      }
    },

    removerPasta: (caminho) => {
      set(({ pastas, conteudo }) => ({
        pastas: pastas.filter((p) => p.caminho !== caminho),
        conteudo: Object.fromEntries(Object.entries(conteudo).filter(([chave]) => chave !== caminho)),
      }));
      void guardar();
    },

    alternarFavorito: (caminho) => {
      set(({ favoritos }) => {
        const novos = new Set(favoritos);
        if (novos.has(caminho)) novos.delete(caminho);
        else novos.add(caminho);
        return { favoritos: novos };
      });
      void guardar();
    },

    definirFiltro: (mudanca) => set(({ filtro }) => ({ filtro: { ...filtro, ...mudanca } })),
  };
});
