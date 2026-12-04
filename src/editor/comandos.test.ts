import { beforeEach, describe, expect, it } from 'vitest';
import { mapaDeExemplo } from '../model/mapaDeExemplo';
import { useEditorStore } from '../store/editorStore';
import { useMapaStore } from '../store/mapaStore';
import { COMANDOS } from './comandos';

const mapa = () => useMapaStore.getState().historico?.presente;
const selecao = () => useEditorStore.getState().selecao;

describe('comandos de edição', () => {
  beforeEach(() => {
    useMapaStore.getState().abrirMapa(mapaDeExemplo());
    useEditorStore.getState().selecionar(['t1', 'sumiu']);
  });

  it('girar para a direita gira a seleção 90°, ignorando ids que não existem', () => {
    COMANDOS.girarDireita.executar();
    expect(mapa()?.tokens.find((t) => t.id === 't1')?.rotacao).toBe(90);
  });

  it('girar para a esquerda gira -90°', () => {
    COMANDOS.girarEsquerda.executar();
    expect(mapa()?.tokens.find((t) => t.id === 't1')?.rotacao).toBe(270);
  });

  it('duplicar seleciona a cópia', () => {
    COMANDOS.duplicar.executar();
    expect(selecao()).toHaveLength(1);
    expect(selecao()[0]).not.toBe('t1');
    expect(mapa()?.tokens).toHaveLength(3);
  });

  it('excluir tira o objeto e limpa a seleção; desfazer devolve', () => {
    COMANDOS.excluir.executar();
    expect(mapa()?.tokens.some((t) => t.id === 't1')).toBe(false);
    expect(selecao()).toEqual([]);
    COMANDOS.desfazer.executar();
    expect(mapa()?.tokens.some((t) => t.id === 't1')).toBe(true);
    COMANDOS.refazer.executar();
    expect(mapa()?.tokens.some((t) => t.id === 't1')).toBe(false);
  });

  it('trazer para frente e enviar para trás trocam a ordem dos tokens', () => {
    COMANDOS.paraFrente.executar();
    expect(mapa()?.tokens.map((t) => t.id)).toEqual(['t2', 't1']);
    COMANDOS.paraTras.executar();
    expect(mapa()?.tokens.map((t) => t.id)).toEqual(['t1', 't2']);
  });

  it('limpar seleção esvazia a seleção', () => {
    COMANDOS.limparSelecao.executar();
    expect(selecao()).toEqual([]);
  });
});
