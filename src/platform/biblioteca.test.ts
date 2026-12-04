import { beforeEach, describe, expect, it, vi } from 'vitest';

const tauri = vi.hoisted(() => ({
  invoke: vi.fn(),
  convertFileSrc: (arquivo: string) => `asset://${arquivo}`,
  isTauri: () => true,
}));
vi.mock('@tauri-apps/api/core', () => tauri);
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }));

const { enderecoMiniatura, esquecerMiniaturas } = await import('./biblioteca');

beforeEach(() => {
  tauri.invoke.mockReset();
  tauri.invoke.mockImplementation((_comando: string, { caminho }: { caminho: string }) =>
    Promise.resolve(`cache/${caminho.length}.png`),
  );
});

describe('enderecoMiniatura', () => {
  it('pede ao Rust uma vez só por imagem', async () => {
    await enderecoMiniatura('C:/Um/a.png');
    await enderecoMiniatura('C:/Um/a.png');
    expect(tauri.invoke).toHaveBeenCalledTimes(1);
  });

  it('depois de esquecer a pasta, pede de novo (a imagem pode ter sido editada)', async () => {
    await enderecoMiniatura('C:/Dois/a.png');
    await enderecoMiniatura('C:/Outra/b.png');
    esquecerMiniaturas('C:/Dois');
    await enderecoMiniatura('C:/Dois/a.png');
    await enderecoMiniatura('C:/Outra/b.png');
    expect(tauri.invoke).toHaveBeenCalledTimes(3);
  });
});
