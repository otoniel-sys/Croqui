import { beforeEach, describe, expect, it } from 'vitest';
import { mapaDeExemplo } from '../model/mapaDeExemplo';
import { colocarImagem } from '../model/colocar';
import { novaCamada } from '../model/criar';
import type { Mapa } from '../model/esquema';
import {
  adicionarCamada,
  atualizarCamada,
  atualizarObjetos,
  duplicar,
  excluir,
  excluirCamada,
  moverCamada,
  moverObjetos,
  moverParaCamada,
} from '../model/operacoes';
import { girarMantendoEncaixe } from '../editor/objetos';
import { temAlteracoes, useMapaStore } from './mapaStore';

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

describe('cada ação do editor desfaz e refaz', () => {
  beforeEach(() => useMapaStore.getState().abrirMapa(mapaDeExemplo()));

  const acoes: [string, (mapa: Mapa) => Mapa][] = [
    ['mover', (m) => moverObjetos(m, ['t1', 'p1'], 1, 2)],
    ['girar mantendo o encaixe', (m) => girarMantendoEncaixe(m, ['p2'], 90)],
    ['redimensionar', (m) => atualizarObjetos(m, { p2: { w: 3, h: 2 } })],
    ['propriedades', (m) => atualizarObjetos(m, { t1: { nome: 'Kian', categoria: 'npc', rotacao: 180 } })],
    ['duplicar', (m) => duplicar(m, ['t1', 'p1']).mapa],
    ['excluir', (m) => excluir(m, ['t1', 'p2'])],
    ['mudar de camada', (m) => moverParaCamada(m, ['p1'], 'c2')],
    ['criar camada', (m) => adicionarCamada(m, novaCamada('Sangue'))],
    ['renomear camada', (m) => atualizarCamada(m, 'c1', { nome: 'Piso' })],
    ['ocultar camada', (m) => atualizarCamada(m, 'c1', { visivel: false })],
    ['travar camada', (m) => atualizarCamada(m, 'c1', { travada: true })],
    ['ordenar camadas', (m) => moverCamada(m, 'c1', 1)],
    ['excluir camada com props', (m) => excluirCamada(m, 'c1')],
    [
      'colocar imagem',
      (m) =>
        colocarImagem(m, { arquivo: 'C:/t/x.png', larguraPx: 140, alturaPx: 140 }, { x: 3, y: 3 }, {
          como: 'token',
          categoria: 'item',
          encaixar: true,
        }).mapa,
    ],
  ];

  it.each(acoes)('%s: um passo, e desfazer e refazer voltam ao mapa certo', (_nome, acao) => {
    const loja = useMapaStore.getState();
    const antes = loja.historico?.presente;
    if (!antes) throw new Error('sem mapa');
    loja.alterar(acao);
    const depois = useMapaStore.getState().historico;
    expect(depois?.presente).not.toBe(antes);
    expect(depois?.passado).toHaveLength(1);

    useMapaStore.getState().desfazer();
    expect(useMapaStore.getState().historico?.presente).toBe(antes);
    useMapaStore.getState().refazer();
    expect(useMapaStore.getState().historico?.presente).toEqual(depois?.presente);
  });
});

describe('alterações não salvas', () => {
  const alterada = () => useMapaStore.getState().alterar((m) => moverObjetos(m, ['t1'], 1, 0));
  const pendente = () => temAlteracoes(useMapaStore.getState());

  beforeEach(() => useMapaStore.getState().abrirMapa(mapaDeExemplo()));

  it('mapa recém-aberto não tem alterações', () => {
    expect(pendente()).toBe(false);
    expect(useMapaStore.getState().arquivo).toBeNull();
  });

  it('abrir com arquivo guarda o caminho', () => {
    useMapaStore.getState().abrirMapa(mapaDeExemplo(), 'C:/m/Mansao.mapa.json');
    expect(useMapaStore.getState().arquivo).toBe('C:/m/Mansao.mapa.json');
    expect(pendente()).toBe(false);
  });

  it('uma mudança marca alteração, e desfazer até o começo desmarca', () => {
    alterada();
    expect(pendente()).toBe(true);
    useMapaStore.getState().desfazer();
    expect(pendente()).toBe(false);
  });

  it('marcarSalvo limpa a marca, e uma nova mudança volta a marcar', () => {
    alterada();
    const gravado = useMapaStore.getState().historico!.presente;
    useMapaStore.getState().marcarSalvo('C:/m/Mansao.mapa.json', gravado);
    expect(pendente()).toBe(false);
    expect(useMapaStore.getState().arquivo).toBe('C:/m/Mansao.mapa.json');
    alterada();
    expect(pendente()).toBe(true);
  });

  it('mudança feita durante o salvamento continua pendente', () => {
    const gravado = useMapaStore.getState().historico!.presente;
    alterada();
    useMapaStore.getState().marcarSalvo('C:/m/Mansao.mapa.json', gravado);
    expect(pendente()).toBe(true);
  });
});
