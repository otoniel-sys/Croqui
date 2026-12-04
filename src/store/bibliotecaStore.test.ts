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
