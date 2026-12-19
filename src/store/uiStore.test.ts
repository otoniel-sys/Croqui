import { beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from './uiStore';

describe('abrirNovoMapa', () => {
  beforeEach(() => useUiStore.getState().fecharDialogo());

  it('abre o Novo mapa sem imagem quando chamado sem argumento', () => {
    useUiStore.getState().abrirNovoMapa();
    expect(useUiStore.getState().dialogo).toEqual({ tipo: 'novoMapa', imagem: null });
  });

  it('abre o Novo mapa já com a imagem escolhida na biblioteca', () => {
    useUiStore.getState().abrirNovoMapa('C:/Mapas/Taverna 20x30.png');
    expect(useUiStore.getState().dialogo).toEqual({ tipo: 'novoMapa', imagem: 'C:/Mapas/Taverna 20x30.png' });
  });

  it('fecharDialogo volta para nenhum diálogo', () => {
    useUiStore.getState().abrirNovoMapa('C:/Mapas/a.png');
    useUiStore.getState().fecharDialogo();
    expect(useUiStore.getState().dialogo).toBeNull();
  });
});

describe('janelas da IA', () => {
  it('abrirConfiguracoesIa e abrirLerBanco abrem as janelas', () => {
    useUiStore.getState().abrirConfiguracoesIa();
    expect(useUiStore.getState().dialogo).toEqual({ tipo: 'configuracoesIa' });
    useUiStore.getState().abrirLerBanco();
    expect(useUiStore.getState().dialogo).toEqual({ tipo: 'lerBanco' });
    useUiStore.getState().fecharDialogo();
  });
});
