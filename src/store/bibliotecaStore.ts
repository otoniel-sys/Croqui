import { create } from 'zustand';
import { ROTULO_CATEGORIA, adicionarPasta, criarItens, type Filtro, type ItemBiblioteca } from '../biblioteca/itens';
import {
  escolherPasta,
  esquecerMiniaturas,
  lerConfig,
  listarImagens,
  salvarConfig,
  type Categoria,
  type ConfigIa,
  type MapaSalvo,
  type PastaBiblioteca,
} from '../platform/biblioteca';
import { esquecerMapa, registrarMapa } from '../biblioteca/meusMapas';
import { criarFila } from '../biblioteca/fila';
import { mensagemDe, useAvisoStore } from './avisoStore';
import { modeloEmUso } from '../ia/conexao';
import type { Provedor } from '../platform/ia';
import { agruparLocais } from '../biblioteca/locais';
// Os dois stores se usam só dentro das ações, nunca ao carregar o módulo.
import { naoLidos, useBancoStore } from './bancoStore';
import { useUiStore } from './uiStore';

export type EstadoPasta =
  | { estado: 'carregando' }
  | { estado: 'pronta'; itens: ItemBiblioteca[] }
  | { estado: 'erro'; mensagem: string };

/** Abas da biblioteca: uma por categoria de imagem, e Meus mapas. */
export type AbaBiblioteca = Categoria | 'meusMapas';

type BibliotecaStore = {
  pastas: PastaBiblioteca[];
  /** Conteúdo de cada pasta, pelo caminho dela. */
  conteudo: Record<string, EstadoPasta>;
  /** Caminhos das imagens favoritas. */
  favoritos: ReadonlySet<string>;
  filtro: Filtro;
  aba: AbaBiblioteca;
  /** Meus mapas, do mais recente para o mais antigo. */
  mapas: MapaSalvo[];
  /** Lê a configuração e carrega as pastas. Chamar de novo não faz nada. */
  iniciar: () => Promise<void>;
  importarPasta: (categoria: Categoria) => Promise<void>;
  carregarPasta: (caminho: string) => Promise<void>;
  removerPasta: (caminho: string) => void;
  alternarFavorito: (caminho: string) => void;
  definirFiltro: (mudanca: Partial<Filtro>) => void;
  /** Uma aba de imagem também vira a categoria do filtro. */
  definirAba: (aba: AbaBiblioteca) => void;
  /** Põe o mapa no topo de Meus mapas (ao salvar ou abrir). */
  registrarMapa: (caminho: string, nome: string) => void;
  /** Tira o mapa de Meus mapas e dos favoritos. O arquivo continua no PC. */
  esquecerMapa: (caminho: string) => void;
  /** Provedor que lê o banco e modelo de cada provedor. */
  ia: ConfigIa;
  /** Muda a configuração da IA e grava pela fila de sempre. */
  definirIa: (mudanca: Partial<ConfigIa>) => void;
  /** Modelo do provedor na conexão em uso, ou o padrão dela; `null` se ainda não há. */
  modeloDe: (provedor: Provedor) => string | null;
};

const IA_VAZIA: ConfigIa = { provedor: null, modelos: {} };

const avisarErro = (texto: string) => useAvisoStore.getState().avisar('erro', texto);

let iniciada = false;
/** Só grava depois de ler a configuração; se ela não abriu, gravar apagaria pastas e favoritos. */
let podeGuardar = false;
/** Uma gravação por vez: duas juntas podiam terminar fora de ordem e perder um favorito. */
const gravar = criarFila(1);

export const useBibliotecaStore = create<BibliotecaStore>()((set, get) => {
  const guardar = () => {
    if (!podeGuardar) {
      avisarErro('As mudanças na biblioteca não estão sendo guardadas, porque as configurações não abriram.');
      return;
    }
    // O estado é lido na hora de gravar, então a última gravação sempre leva o mais novo.
    gravar(() => {
      const { pastas, favoritos, mapas, ia } = get();
      return salvarConfig({ versao: 1, pastas, favoritos: [...favoritos], mapas, ia });
    }).catch((erro: unknown) => avisarErro(`Não foi possível guardar a biblioteca. ${mensagemDe(erro)}`));
  };

  const mudarConteudo = (caminho: string, estado: EstadoPasta) =>
    set(({ conteudo }) => ({ conteudo: { ...conteudo, [caminho]: estado } }));

  /** Depois de importar mapas: com uma IA escolhida e algo novo para ler, abre Ler o banco. */
  const oferecerLeitura = (caminho: string) => {
    const estado = get().conteudo[caminho];
    if (!get().ia.provedor || estado?.estado !== 'pronta') return;
    // A pasta pode demorar a carregar: não troca uma janela que o usuário abriu nesse meio-tempo.
    if (useUiStore.getState().dialogo) return;
    const novos = naoLidos(agruparLocais(estado.itens), useBancoStore.getState().leituras);
    if (novos.length > 0) useUiStore.getState().abrirLerBanco();
  };

  return {
    pastas: [],
    conteudo: {},
    favoritos: new Set(),
    filtro: { categoria: 'mapas', busca: '', soFavoritos: false },
    aba: 'mapas',
    mapas: [],
    ia: IA_VAZIA,

    iniciar: async () => {
      if (iniciada) return;
      iniciada = true;
      try {
        const { config, aviso } = await lerConfig();
        if (aviso) avisarErro(aviso);
        podeGuardar = true;
        set({
          pastas: config.pastas,
          favoritos: new Set(config.favoritos),
          mapas: config.mapas ?? [],
          ia: config.ia ?? IA_VAZIA,
        });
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
      set(({ filtro }) => ({ pastas: resultado.pastas, filtro: { ...filtro, categoria }, aba: categoria }));
      guardar();
      await get().carregarPasta(caminho);
      if (categoria === 'mapas') oferecerLeitura(caminho);
    },

    carregarPasta: async (caminho) => {
      const pasta = get().pastas.find((p) => p.caminho === caminho);
      if (!pasta) return;
      mudarConteudo(caminho, { estado: 'carregando' });
      esquecerMiniaturas(caminho);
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
      guardar();
    },

    alternarFavorito: (caminho) => {
      set(({ favoritos }) => {
        const novos = new Set(favoritos);
        if (novos.has(caminho)) novos.delete(caminho);
        else novos.add(caminho);
        return { favoritos: novos };
      });
      guardar();
    },

    definirFiltro: (mudanca) => set(({ filtro }) => ({ filtro: { ...filtro, ...mudanca } })),

    definirAba: (aba) =>
      set(({ filtro }) => (aba === 'meusMapas' ? { aba } : { aba, filtro: { ...filtro, categoria: aba } })),

    registrarMapa: (caminho, nome) => {
      set(({ mapas }) => ({ mapas: registrarMapa(mapas, { caminho, nome }, Date.now()) }));
      guardar();
    },

    esquecerMapa: (caminho) => {
      set(({ mapas, favoritos }) => {
        const novos = new Set(favoritos);
        novos.delete(caminho);
        return { mapas: esquecerMapa(mapas, caminho), favoritos: novos };
      });
      guardar();
    },

    definirIa: (mudanca) => {
      set(({ ia }) => ({ ia: { ...ia, ...mudanca } }));
      guardar();
    },

    modeloDe: (provedor) => modeloEmUso(get().ia, provedor),
  };
});
