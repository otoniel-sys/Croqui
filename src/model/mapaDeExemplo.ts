import type { Mapa } from './esquema';

/**
 * Mapa pequeno e válido, usado nos testes.
 * Camadas: "Chão" (c1) embaixo e "Móveis" (c2) em cima.
 * Props: p1 e p3 no Chão, p2 nos Móveis.
 */
export function mapaDeExemplo(): Mapa {
  return {
    versao: 1,
    nome: 'Mansão',
    grid: { colunas: 10, linhas: 8, pxPorQuadrado: 140 },
    background: { tipo: 'cor', cor: '#202020' },
    imagens: {
      img1: { id: 'img1', arquivo: 'C:/mapas/barril.png', larguraPx: 140, alturaPx: 140 },
      img2: { id: 'img2', arquivo: 'C:/mapas/mesa.png', larguraPx: 280, alturaPx: 140 },
    },
    camadas: [
      { id: 'c1', nome: 'Chão', visivel: true, travada: false },
      { id: 'c2', nome: 'Móveis', visivel: true, travada: false },
    ],
    props: [
      { id: 'p1', nome: 'Barril', imagemId: 'img1', x: 1.5, y: 1.5, w: 1, h: 1, rotacao: 0, camadaId: 'c1' },
      { id: 'p2', nome: 'Mesa', imagemId: 'img2', x: 4, y: 3.5, w: 2, h: 1, rotacao: 0, camadaId: 'c2' },
      { id: 'p3', nome: 'Barril', imagemId: 'img1', x: 2.5, y: 1.5, w: 1, h: 1, rotacao: 0, camadaId: 'c1' },
    ],
    tokens: [
      {
        id: 't1', nome: 'Agente', imagemId: 'img1', x: 5.5, y: 5.5, w: 1, h: 1, rotacao: 0,
        categoria: 'jogador', descricao: '',
      },
      {
        id: 't2', nome: 'Zumbi de Sangue', imagemId: 'img1', x: 7.5, y: 5.5, w: 1, h: 1, rotacao: 0,
        categoria: 'criatura', descricao: 'Vida 45',
      },
    ],
    fog: [{ id: 'n1', tipo: 'retangulo', x: 0, y: 0, w: 3, h: 2 }],
  };
}
