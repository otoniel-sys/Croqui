/** Leva uma imagem (da biblioteca) para o mapa como token ou prop. */
import { gerarId as gerarIdPadrao, novoProp, novoToken } from './criar';
import { encaixar as encaixarNaGrade } from './encaixe';
import type { CategoriaToken, Mapa } from './esquema';
import { adicionarImagem, adicionarProp, adicionarToken } from './operacoes';

export type PedidoImagem = { arquivo: string; larguraPx: number; alturaPx: number };
export type OpcoesColocar = { como: 'prop'; camadaId: string } | { como: 'token'; categoria: CategoriaToken };

/** Id da imagem com esse arquivo; acrescenta a imagem ao mapa se ainda não estiver lá. */
export function garantirImagem(
  mapa: Mapa,
  pedido: PedidoImagem,
  gerarId: () => string = gerarIdPadrao,
): { mapa: Mapa; imagemId: string } {
  const existente = Object.values(mapa.imagens).find((imagem) => imagem.arquivo === pedido.arquivo);
  if (existente) return { mapa, imagemId: existente.id };
  const id = gerarId();
  return { mapa: adicionarImagem(mapa, { id, ...pedido }), imagemId: id };
}

const limitar = (valor: number, min: number, max: number) => Math.min(Math.max(valor, min), Math.max(min, max));

/**
 * Coloca a imagem com o centro em `centro` (em quadrados), inteira dentro do mapa e encaixada na
 * grade se pedido. Devolve o id do objeto novo, ou `null` (com o mesmo mapa) se a camada não existe.
 */
export function colocarImagem(
  mapa: Mapa,
  pedido: PedidoImagem,
  centro: { x: number; y: number },
  opcoes: OpcoesColocar & { encaixar: boolean },
  gerarId: () => string = gerarIdPadrao,
): { mapa: Mapa; id: string | null } {
  if (opcoes.como === 'prop' && !mapa.camadas.some((camada) => camada.id === opcoes.camadaId)) {
    return { mapa, id: null };
  }
  const comImagem = garantirImagem(mapa, pedido, gerarId);
  const imagem = comImagem.mapa.imagens[comImagem.imagemId];
  if (!imagem) return { mapa, id: null };

  const id = gerarId();
  const objeto =
    opcoes.como === 'prop'
      ? { ...novoProp(comImagem.mapa, imagem, centro, opcoes.camadaId), id }
      : { ...novoToken(imagem, centro, opcoes.categoria), id };

  const { colunas, linhas } = mapa.grid;
  const dentro = {
    x: limitar(centro.x, objeto.w / 2, colunas - objeto.w / 2),
    y: limitar(centro.y, objeto.h / 2, linhas - objeto.h / 2),
  };
  const posicao = opcoes.encaixar ? encaixarNaGrade({ ...objeto, ...dentro }) : dentro;

  const novoMapa =
    'camadaId' in objeto
      ? adicionarProp(comImagem.mapa, { ...objeto, ...posicao })
      : adicionarToken(comImagem.mapa, { ...objeto, ...posicao });
  return { mapa: novoMapa, id };
}
