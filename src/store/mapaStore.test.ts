import { beforeEach, describe, expect, it } from 'vitest';
import { mapaDeExemplo } from '../model/mapaDeExemplo';
import { moverObjetos } from '../model/operacoes';
import { useMapaStore } from './mapaStore';

const xDoT1 = () => useMapaStore.getState().historico?.presente.tokens.find((t) => t.id === 't1')?.x;

describe('prévia de um gesto contínuo', () => {
  beforeEach(() => useMapaStore.getState().abrirMapa(mapaDeExemplo()));

  it('cada prévia parte do estado de antes do gesto', () => {
    const { previa } = useMapaStore.getState();
    previa((base) => moverObjetos(base, ['t1'], 1, 0));
    previa((base) => moverObjetos(base, ['t1'], 1, 0));
    expect(xDoT1()).toBe(6.5);
  });

  it('confirmar grava um passo só, que o desfazer volta', () => {
    const { previa, confirmarPrevia, desfazer } = useMapaStore.getState();
    previa((base) => moverObjetos(base, ['t1'], 1, 0));
    previa((base) => moverObjetos(base, ['t1'], 2, 0));
    confirmarPrevia();
    expect(xDoT1()).toBe(7.5);
    desfazer();
    expect(xDoT1()).toBe(5.5);
  });

  it('cancelar volta ao início sem gravar passo', () => {
    const { previa, cancelarPrevia } = useMapaStore.getState();
    previa((base) => moverObjetos(base, ['t1'], 1, 0));
    cancelarPrevia();
    expect(xDoT1()).toBe(5.5);
    expect(useMapaStore.getState().historico?.passado).toHaveLength(0);
  });
});
