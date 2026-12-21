import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfigBiblioteca } from '../platform/biblioteca';

const plataforma = vi.hoisted(() => ({
  lerConfig: vi.fn(),
  salvarConfig: vi.fn(),
  listarImagens: vi.fn(),
  escolherPasta: vi.fn(),
  esquecerMiniaturas: vi.fn(),
}));
vi.mock('../platform/biblioteca', () => plataforma);

/** O store guarda "já iniciou" no módulo: cada teste carrega um novo. */
async function novoStore() {
  vi.resetModules();
  const { useBibliotecaStore } = await import('./bibliotecaStore');
  return useBibliotecaStore;
}

const esperarTarefas = () => new Promise((resolver) => setTimeout(resolver, 0));

beforeEach(() => {
  vi.clearAllMocks();
  plataforma.listarImagens.mockResolvedValue([]);
  plataforma.salvarConfig.mockResolvedValue(undefined);
});

describe('guardar a biblioteca', () => {
  it('não grava por cima quando a configuração existe mas não abriu', async () => {
    plataforma.lerConfig.mockRejectedValue('Não foi possível ler as configurações da biblioteca');
    const store = await novoStore();

    await store.getState().iniciar();
    store.getState().alternarFavorito('C:/Mapas/a.png');
    await esperarTarefas();

    expect(plataforma.salvarConfig).not.toHaveBeenCalled();
  });

  it('grava uma vez de cada vez, e a última gravação leva o estado mais novo', async () => {
    plataforma.lerConfig.mockResolvedValue({ config: { versao: 1, pastas: [], favoritos: [] }, aviso: null });
    const gravacoes: { config: ConfigBiblioteca; terminar: () => void }[] = [];
    plataforma.salvarConfig.mockImplementation(
      (config: ConfigBiblioteca) => new Promise<void>((terminar) => gravacoes.push({ config, terminar })),
    );
    const store = await novoStore();
    await store.getState().iniciar();

    store.getState().alternarFavorito('C:/Mapas/a.png');
    store.getState().alternarFavorito('C:/Mapas/b.png');
    await esperarTarefas();
    expect(gravacoes).toHaveLength(1);

    gravacoes[0]?.terminar();
    await esperarTarefas();
    expect(gravacoes).toHaveLength(2);
    expect(gravacoes[1]?.config.favoritos).toEqual(['C:/Mapas/a.png', 'C:/Mapas/b.png']);
  });
});

describe('Meus mapas', () => {
  const configVazia = { versao: 1, pastas: [], favoritos: [], mapas: [] };

  it('registrar um mapa grava a configuração com ele', async () => {
    plataforma.lerConfig.mockResolvedValue({ config: configVazia, aviso: null });
    const store = await novoStore();
    await store.getState().iniciar();

    store.getState().registrarMapa('C:/m/Mansao.mapa.json', 'Mansão');
    await esperarTarefas();

    const gravada = plataforma.salvarConfig.mock.calls.at(-1)?.[0] as ConfigBiblioteca;
    expect(gravada.mapas).toEqual([
      { caminho: 'C:/m/Mansao.mapa.json', nome: 'Mansão', abertoEm: expect.any(Number) as number },
    ]);
  });

  it('configuração antiga sem mapas começa com a lista vazia', async () => {
    plataforma.lerConfig.mockResolvedValue({ config: { versao: 1, pastas: [], favoritos: [] }, aviso: null });
    const store = await novoStore();
    await store.getState().iniciar();
    expect(store.getState().mapas).toEqual([]);
  });

  it('esquecer um mapa também tira dos favoritos', async () => {
    const mapa = { caminho: 'C:/m/Mansao.mapa.json', nome: 'Mansão', abertoEm: 1 };
    plataforma.lerConfig.mockResolvedValue({
      config: { ...configVazia, mapas: [mapa], favoritos: [mapa.caminho] },
      aviso: null,
    });
    const store = await novoStore();
    await store.getState().iniciar();

    store.getState().esquecerMapa(mapa.caminho);

    expect(store.getState().mapas).toEqual([]);
    expect(store.getState().favoritos.has(mapa.caminho)).toBe(false);
  });

  it('a aba de Meus mapas não muda a categoria; uma aba de imagem muda', async () => {
    const store = await novoStore();
    store.getState().definirAba('tokens');
    store.getState().definirAba('meusMapas');
    expect(store.getState().aba).toBe('meusMapas');
    expect(store.getState().filtro.categoria).toBe('tokens');
  });
});

describe('configuração da IA', () => {
  const configVazia = { versao: 1, pastas: [], favoritos: [], mapas: [] };

  it('configuração sem ia começa sem provedor e sem modelos', async () => {
    plataforma.lerConfig.mockResolvedValue({ config: configVazia, aviso: null });
    const store = await novoStore();
    await store.getState().iniciar();

    expect(store.getState().ia).toEqual({ provedor: null, modelos: {} });
  });

  it('lê a ia gravada', async () => {
    const ia = { provedor: 'gemini', modelos: { gemini: 'gemini-x' } };
    plataforma.lerConfig.mockResolvedValue({ config: { ...configVazia, ia }, aviso: null });
    const store = await novoStore();
    await store.getState().iniciar();

    expect(store.getState().ia).toEqual(ia);
    expect(store.getState().modeloDe('gemini')).toBe('gemini-x');
  });

  it('definirIa grava a configuração com a ia nova', async () => {
    plataforma.lerConfig.mockResolvedValue({ config: configVazia, aviso: null });
    const store = await novoStore();
    await store.getState().iniciar();

    store.getState().definirIa({ provedor: 'claude' });
    await esperarTarefas();

    expect(plataforma.salvarConfig).toHaveBeenLastCalledWith(
      expect.objectContaining({ ia: { provedor: 'claude', modelos: {} } }),
    );
  });

  it('modelo padrão: Claude e Gemini têm, GPT não', async () => {
    plataforma.lerConfig.mockResolvedValue({ config: configVazia, aviso: null });
    const store = await novoStore();
    await store.getState().iniciar();

    expect(store.getState().modeloDe('claude')).toBe('opus');
    expect(store.getState().modeloDe('gemini')).toBe('gemini-helium-low');
    expect(store.getState().modeloDe('openai')).toBeNull();
  });
});

describe('ler o banco depois de importar', () => {
  const configVazia = { versao: 1, pastas: [], favoritos: [], mapas: [] };
  const IMAGENS = [{ caminho: 'C:/Mapas/Igreja 13x26/igreja.jpg', larguraPx: 1820, alturaPx: 3640 }];

  async function importar(categoria: 'mapas' | 'tokens', provedor: 'claude' | null) {
    plataforma.lerConfig.mockResolvedValue({ config: { ...configVazia, ia: { provedor, modelos: {} } }, aviso: null });
    plataforma.escolherPasta.mockResolvedValue('C:/Mapas');
    plataforma.listarImagens.mockResolvedValue(IMAGENS);
    const store = await novoStore();
    const { useUiStore } = await import('./uiStore');
    await store.getState().iniciar();
    await store.getState().importarPasta(categoria);
    return useUiStore.getState().dialogo;
  }

  it('importar pasta de mapas com provedor configurado abre Ler o banco', async () => {
    expect(await importar('mapas', 'claude')).toEqual({ tipo: 'lerBanco' });
  });

  it('sem provedor não abre', async () => {
    expect(await importar('mapas', null)).toBeNull();
  });

  it('pasta de tokens não abre', async () => {
    expect(await importar('tokens', 'claude')).toBeNull();
  });
});

describe('ler o banco depois de importar, com outra janela aberta', () => {
  it('não troca uma janela que o usuário abriu enquanto a pasta carregava', async () => {
    plataforma.lerConfig.mockResolvedValue({
      config: { versao: 1, pastas: [], favoritos: [], mapas: [], ia: { provedor: 'claude', modelos: {} } },
      aviso: null,
    });
    plataforma.escolherPasta.mockResolvedValue('C:/Mapas');
    const store = await novoStore();
    const { useUiStore } = await import('./uiStore');
    plataforma.listarImagens.mockImplementation(async () => {
      useUiStore.getState().abrirNovoMapa();
      return [{ caminho: 'C:/Mapas/Igreja 13x26/igreja.jpg', larguraPx: 1820, alturaPx: 3640 }];
    });
    await store.getState().iniciar();
    await store.getState().importarPasta('mapas');
    expect(useUiStore.getState().dialogo).toEqual({ tipo: 'novoMapa', imagem: null });
  });
});
