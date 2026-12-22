import { beforeEach, describe, expect, it } from 'vitest';
import { mapaDeExemplo } from '../model/mapaDeExemplo';
import { atualizarCamada, moverObjetos } from '../model/operacoes';
import { useEditorStore } from '../store/editorStore';
import { useMapaStore } from '../store/mapaStore';
import { useUiStore } from '../store/uiStore';
import { COMANDOS, type Comando } from './comandos';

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

  it('girar com R mantém um prop 2×1 encaixado na grade', () => {
    useEditorStore.getState().selecionar(['p2']);
    COMANDOS.girarDireita.executar();
    expect(mapa()?.props.find((p) => p.id === 'p2')).toMatchObject({ rotacao: 90, x: 4.5, y: 4 });
  });

  it('Esc durante o arraste desfaz a prévia e mantém a seleção', () => {
    useMapaStore.getState().previa((base) => moverObjetos(base, ['t1'], 2, 0));
    COMANDOS.limparSelecao.executar();
    expect(mapa()?.tokens.find((t) => t.id === 't1')?.x).toBe(5.5);
    expect(selecao()).toEqual(['t1', 'sumiu']);
    expect(useMapaStore.getState().historico?.passado).toHaveLength(0);
  });

  it('duplicar com dois selecionados copia os dois, cada um na própria camada', () => {
    useEditorStore.getState().selecionar(['t1', 'p1']);
    COMANDOS.duplicar.executar();
    const novos = selecao();
    expect(novos).toHaveLength(2);
    expect(novos).not.toContain('t1');
    expect(mapa()?.tokens.filter((t) => novos.includes(t.id))).toHaveLength(1);
    expect(mapa()?.props.find((p) => novos.includes(p.id))?.camadaId).toBe('c1');
  });

  it('depois de desfazer um duplicar, os comandos ignoram a cópia que sumiu', () => {
    COMANDOS.duplicar.executar();
    COMANDOS.desfazer.executar();
    const antes = useMapaStore.getState().historico;
    COMANDOS.girarDireita.executar();
    COMANDOS.excluir.executar();
    expect(useMapaStore.getState().historico?.presente).toBe(antes?.presente);
    expect(useMapaStore.getState().historico?.passado).toHaveLength(antes?.passado.length ?? -1);
  });

  it.each([
    ['travada', { travada: true }],
    ['oculta', { visivel: false }],
  ])('props de camada %s saem da seleção: girar e excluir só pegam o resto', (_caso, mudanca) => {
    useEditorStore.getState().selecionar(['p1', 't1']);
    useMapaStore.getState().alterar((m) => atualizarCamada(m, 'c1', mudanca));
    COMANDOS.girarDireita.executar();
    expect(mapa()?.props.find((p) => p.id === 'p1')?.rotacao).toBe(0);
    expect(mapa()?.tokens.find((t) => t.id === 't1')?.rotacao).toBe(90);
    COMANDOS.excluir.executar();
    expect(mapa()?.props.some((p) => p.id === 'p1')).toBe(true);
    expect(mapa()?.tokens.some((t) => t.id === 't1')).toBe(false);
  });
});

describe('comandos da IA', () => {
  it('configuracoesIa e lerBanco existem com os atalhos e abrem as janelas', () => {
    expect(COMANDOS.configuracoesIa.atalho).toBe('Ctrl+,');
    expect(COMANDOS.lerBanco.atalho).toBe('Ctrl+Shift+L');
    COMANDOS.configuracoesIa.executar();
    expect(useUiStore.getState().dialogo).toEqual({ tipo: 'configuracoesIa' });
    COMANDOS.lerBanco.executar();
    expect(useUiStore.getState().dialogo).toEqual({ tipo: 'lerBanco' });
    useUiStore.getState().fecharDialogo();
  });

  it('nenhum atalho se repete', () => {
    const atalhos = Object.values<Comando>(COMANDOS).flatMap(({ atalho }) => (atalho ? [atalho.toLowerCase()] : []));
    expect(new Set(atalhos).size).toBe(atalhos.length);
  });
});

describe('gerar mapa', () => {
  beforeEach(() => useUiStore.setState({ dialogo: null }));

  it('Ctrl+G abre a janela vazia', () => {
    useMapaStore.getState().abrirMapa(mapaDeExemplo());
    expect(COMANDOS.gerarMapa.atalho).toBe('Ctrl+G');
    COMANDOS.gerarMapa.executar();
    expect(useUiStore.getState().dialogo).toEqual({ tipo: 'gerarMapa', descricao: '' });
  });

  it('gerar de novo só vale para um mapa gerado, e traz a descrição dele', () => {
    useMapaStore.getState().abrirMapa(mapaDeExemplo());
    expect(COMANDOS.gerarDeNovo.ativo()).toBe(false);

    useMapaStore.getState().abrirMapa({ ...mapaDeExemplo(), geracao: { descricao: 'Porão com zumbis' } });
    expect(COMANDOS.gerarDeNovo.ativo()).toBe(true);
    COMANDOS.gerarDeNovo.executar();
    expect(useUiStore.getState().dialogo).toEqual({ tipo: 'gerarMapa', descricao: 'Porão com zumbis' });
  });
});
