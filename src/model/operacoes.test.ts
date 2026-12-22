import { describe, expect, it } from 'vitest';
import { validarMapa, type Imagem } from './esquema';
import { mapaDeExemplo } from './mapaDeExemplo';
import {
  TAMANHO_MINIMO,
  adicionarCamada,
  adicionarImagem,
  adicionarNevoa,
  adicionarProp,
  adicionarToken,
  atualizarCamada,
  atualizarObjetos,
  definirFundo,
  duplicar,
  enviarParaTras,
  excluir,
  excluirCamada,
  girarObjetos,
  moverCamada,
  moverObjetos,
  moverParaCamada,
  renomearMapa,
  trazerParaFrente,
} from './operacoes';

const ids = <T extends { id: string }>(lista: readonly T[]) => lista.map((item) => item.id);
const contador = () => {
  let n = 0;
  return () => `novo${++n}`;
};

describe('regras gerais', () => {
  it('não altera o mapa recebido', () => {
    const mapa = mapaDeExemplo();
    moverObjetos(mapa, ['p1', 't1', 'n1'], 1, 1);
    excluirCamada(mapa, 'c1');
    expect(mapa).toEqual(mapaDeExemplo());
  });

  it('devolve o mesmo mapa quando nada muda, para não gravar passo à toa', () => {
    const mapa = mapaDeExemplo();
    expect(moverObjetos(mapa, ['sumiu'], 1, 1)).toBe(mapa);
    expect(moverObjetos(mapa, ['p1'], 0, 0)).toBe(mapa);
    expect(atualizarCamada(mapa, 'sumiu', { nome: 'x' })).toBe(mapa);
    expect(excluir(mapa, [])).toBe(mapa);
  });
});

describe('mapa, imagens e fundo', () => {
  const nova: Imagem = { id: 'img3', arquivo: 'C:/mapas/porao.jpg', larguraPx: 1400, alturaPx: 1120 };

  it('renomeia o mapa', () => {
    expect(renomearMapa(mapaDeExemplo(), 'Casarão').nome).toBe('Casarão');
  });

  it('adiciona imagem uma vez só', () => {
    const mapa = adicionarImagem(mapaDeExemplo(), nova);
    expect(mapa.imagens.img3).toEqual(nova);
    expect(adicionarImagem(mapa, nova)).toBe(mapa);
  });

  it('troca o fundo só se a imagem existir', () => {
    const mapa = mapaDeExemplo();
    expect(definirFundo(mapa, { tipo: 'imagem', imagemId: 'img2' }).background).toEqual({
      tipo: 'imagem',
      imagemId: 'img2',
    });
    expect(definirFundo(mapa, { tipo: 'imagem', imagemId: 'sumiu' })).toBe(mapa);
    const partes = [{ imagemId: 'img1', x: 0, y: 0, colunas: 5, linhas: 8 }];
    expect(
      definirFundo(mapa, { tipo: 'mosaico', cor: '#141414', partes: [...partes, { ...partes[0]!, imagemId: 'sumiu' }] }),
    ).toBe(mapa);
    expect(definirFundo(mapa, { tipo: 'mosaico', cor: '#141414', partes }).background.tipo).toBe('mosaico');
    expect(definirFundo(mapa, { tipo: 'cor', cor: '#000000' }).background).toEqual({
      tipo: 'cor',
      cor: '#000000',
    });
  });
});

describe('camadas', () => {
  it('nova camada entra no topo', () => {
    const mapa = adicionarCamada(mapaDeExemplo(), { id: 'c3', nome: 'Sangue', visivel: true, travada: false });
    expect(ids(mapa.camadas)).toEqual(['c1', 'c2', 'c3']);
  });

  it('renomeia, oculta e trava', () => {
    const mapa = atualizarCamada(mapaDeExemplo(), 'c2', { nome: 'Mobília', visivel: false, travada: true });
    expect(mapa.camadas[1]).toEqual({ id: 'c2', nome: 'Mobília', visivel: false, travada: true });
  });

  it('muda a ordem e limita a posição às pontas', () => {
    expect(ids(moverCamada(mapaDeExemplo(), 'c1', 1).camadas)).toEqual(['c2', 'c1']);
    expect(ids(moverCamada(mapaDeExemplo(), 'c2', -5).camadas)).toEqual(['c2', 'c1']);
    const mapa = mapaDeExemplo();
    expect(moverCamada(mapa, 'c2', 9)).toBe(mapa);
  });

  it('excluir uma camada exclui os props dela', () => {
    const mapa = excluirCamada(mapaDeExemplo(), 'c1');
    expect(ids(mapa.camadas)).toEqual(['c2']);
    expect(ids(mapa.props)).toEqual(['p2']);
    expect(validarMapa(mapa).ok).toBe(true);
  });

  it('não exclui a última camada', () => {
    const mapa = excluirCamada(mapaDeExemplo(), 'c1');
    expect(excluirCamada(mapa, 'c2')).toBe(mapa);
  });
});

describe('adicionar objetos', () => {
  const base = { nome: 'Caixa', imagemId: 'img1', x: 3.5, y: 3.5, w: 1, h: 1, rotacao: 0 };

  it('prop entra na frente da sua camada', () => {
    const mapa = adicionarProp(mapaDeExemplo(), { ...base, id: 'p4', camadaId: 'c1' });
    expect(ids(mapa.props)).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(validarMapa(mapa).ok).toBe(true);
  });

  it('recusa prop com camada ou imagem que não existe', () => {
    const mapa = mapaDeExemplo();
    expect(adicionarProp(mapa, { ...base, id: 'p4', camadaId: 'sumiu' })).toBe(mapa);
    expect(adicionarProp(mapa, { ...base, id: 'p4', camadaId: 'c1', imagemId: 'sumiu' })).toBe(mapa);
  });

  it('recusa id repetido', () => {
    const mapa = mapaDeExemplo();
    expect(adicionarProp(mapa, { ...base, id: 't1', camadaId: 'c1' })).toBe(mapa);
  });

  it('adiciona token e névoa', () => {
    let mapa = adicionarToken(mapaDeExemplo(), { ...base, id: 't3', categoria: 'npc', descricao: '' });
    mapa = adicionarNevoa(mapa, { id: 'n2', tipo: 'retangulo', x: 5, y: 5, w: 2, h: 2 });
    expect(ids(mapa.tokens)).toEqual(['t1', 't2', 't3']);
    expect(ids(mapa.fog)).toEqual(['n1', 'n2']);
    expect(validarMapa(mapa).ok).toBe(true);
  });
});

describe('mover, girar e alterar', () => {
  it('move props, tokens e névoa juntos', () => {
    const mapa = moverObjetos(mapaDeExemplo(), ['p1', 't1', 'n1'], 2, -1);
    expect(mapa.props[0]).toMatchObject({ x: 3.5, y: 0.5 });
    expect(mapa.tokens[0]).toMatchObject({ x: 7.5, y: 4.5 });
    expect(mapa.fog[0]).toMatchObject({ x: 2, y: -1 });
    expect(mapa.props[1]).toEqual(mapaDeExemplo().props[1]);
  });

  it('gira e mantém a rotação entre 0 e 360', () => {
    let mapa = girarObjetos(mapaDeExemplo(), ['p2', 't1'], 90);
    expect(mapa.props[1]!.rotacao).toBe(90);
    expect(mapa.tokens[0]!.rotacao).toBe(90);
    mapa = girarObjetos(mapa, ['p2'], -180);
    expect(mapa.props[1]!.rotacao).toBe(270);
  });

  it('girar ignora a névoa', () => {
    const mapa = mapaDeExemplo();
    expect(girarObjetos(mapa, ['n1'], 90)).toBe(mapa);
  });

  it('altera campos de cada objeto', () => {
    const mapa = atualizarObjetos(mapaDeExemplo(), {
      p1: { nome: 'Barril velho', w: 1.5, rotacao: 370 },
      t2: { descricao: 'Vida 60', categoria: 'npc' },
      n1: { w: 4 },
    });
    expect(mapa.props[0]).toMatchObject({ nome: 'Barril velho', w: 1.5, rotacao: 10 });
    expect(mapa.tokens[1]).toMatchObject({ descricao: 'Vida 60', categoria: 'npc' });
    expect(mapa.fog[0]!.w).toBe(4);
    expect(validarMapa(mapa).ok).toBe(true);
  });

  it('não põe campos de token num prop nem campos de objeto na névoa', () => {
    const mapa = atualizarObjetos(mapaDeExemplo(), {
      p1: { descricao: 'x', categoria: 'npc' },
      n1: { nome: 'x', rotacao: 90 },
    });
    expect(mapa.props[0]).toEqual(mapaDeExemplo().props[0]);
    expect(mapa.fog[0]).toEqual(mapaDeExemplo().fog[0]);
  });

  it(`não deixa o tamanho ficar menor que ${TAMANHO_MINIMO}`, () => {
    const mapa = atualizarObjetos(mapaDeExemplo(), { p1: { w: 0, h: -3 }, n1: { w: 0 } });
    expect(mapa.props[0]).toMatchObject({ w: TAMANHO_MINIMO, h: TAMANHO_MINIMO });
    expect(mapa.fog[0]!.w).toBe(TAMANHO_MINIMO);
    expect(validarMapa(mapa).ok).toBe(true);
  });
});

describe('excluir e duplicar', () => {
  it('exclui de qualquer lista', () => {
    const mapa = excluir(mapaDeExemplo(), ['p2', 't1', 'n1']);
    expect(ids(mapa.props)).toEqual(['p1', 'p3']);
    expect(ids(mapa.tokens)).toEqual(['t2']);
    expect(mapa.fog).toEqual([]);
  });

  it('duplica um quadrado para a direita e para baixo, logo à frente do original', () => {
    const { mapa, novosIds } = duplicar(mapaDeExemplo(), ['p1', 't2', 'n1'], contador());
    expect(novosIds).toEqual(['novo1', 'novo2', 'novo3']);
    expect(ids(mapa.props)).toEqual(['p1', 'novo1', 'p2', 'p3']);
    expect(mapa.props[1]).toMatchObject({ nome: 'Barril', x: 2.5, y: 2.5, camadaId: 'c1' });
    expect(ids(mapa.tokens)).toEqual(['t1', 't2', 'novo2']);
    expect(mapa.tokens[2]).toMatchObject({ x: 8.5, y: 6.5, descricao: 'Vida 45' });
    expect(mapa.fog[1]).toMatchObject({ id: 'novo3', x: 1, y: 1 });
    expect(validarMapa(mapa).ok).toBe(true);
  });

  it('duplicar nada devolve o mesmo mapa', () => {
    const mapa = mapaDeExemplo();
    expect(duplicar(mapa, ['sumiu'], contador())).toEqual({ mapa, novosIds: [] });
  });
});

describe('ordem dentro da camada', () => {
  it('trazer para frente passa o prop seguinte da mesma camada', () => {
    // p1 (c1), p2 (c2), p3 (c1): p1 precisa pular p2, que é de outra camada.
    expect(ids(trazerParaFrente(mapaDeExemplo(), ['p1']).props)).toEqual(['p2', 'p3', 'p1']);
  });

  it('enviar para trás passa o prop anterior da mesma camada', () => {
    expect(ids(enviarParaTras(mapaDeExemplo(), ['p3']).props)).toEqual(['p3', 'p1', 'p2']);
  });

  it('quem já está na ponta não se mexe', () => {
    const mapa = mapaDeExemplo();
    expect(trazerParaFrente(mapa, ['p3'])).toBe(mapa);
    expect(enviarParaTras(mapa, ['p1'])).toBe(mapa);
  });

  it('vários selecionados andam juntos sem trocar de ordem entre si', () => {
    const mapa = adicionarProp(mapaDeExemplo(), {
      id: 'p4', nome: 'x', imagemId: 'img1', x: 0.5, y: 0.5, w: 1, h: 1, rotacao: 0, camadaId: 'c1',
    });
    // Ordem no Chão: p1, p3, p4.
    expect(ids(trazerParaFrente(mapa, ['p1', 'p3']).props)).toEqual(['p2', 'p4', 'p1', 'p3']);
    const ponta = trazerParaFrente(mapa, ['p3', 'p4']);
    expect(ponta).toBe(mapa);
  });

  it('tokens mudam de ordem entre tokens', () => {
    expect(ids(trazerParaFrente(mapaDeExemplo(), ['t1']).tokens)).toEqual(['t2', 't1']);
  });
});

describe('mover para outra camada', () => {
  it('leva os props para a frente da camada nova', () => {
    const mapa = moverParaCamada(mapaDeExemplo(), ['p1'], 'c2');
    expect(mapa.props.map((p) => [p.id, p.camadaId])).toEqual([
      ['p2', 'c2'],
      ['p3', 'c1'],
      ['p1', 'c2'],
    ]);
  });

  it('recusa camada que não existe', () => {
    const mapa = mapaDeExemplo();
    expect(moverParaCamada(mapa, ['p1'], 'sumiu')).toBe(mapa);
  });
});
