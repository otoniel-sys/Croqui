import type Konva from 'konva';
import { useEffect, useMemo, useRef } from 'react';
import { Image as ImagemKonva, Rect, Transformer } from 'react-konva';
import type { Imagem, Mapa, Prop, Token } from '../model/esquema';
import { atualizarObjetos, moverObjetos, type MudancaObjeto } from '../model/operacoes';
import { useEditorStore } from '../store/editorStore';
import { useMapaStore } from '../store/mapaStore';
import { corDoTema } from './corDoTema';
import {
  clicarObjeto,
  deslocamentoDoArraste,
  mudancaDaTransformacao,
  propsEmOrdem,
  selecaoValida,
  selecionaveis,
  type Caixa,
} from './objetos';
import { useImagem } from './useImagem';

const ANGULOS_RETOS = [0, 90, 180, 270];
/** Menor lado de um objeto, em quadrados, ao redimensionar com as alças. */
const LADO_MINIMO = 0.1;

type Props = { mapa: Mapa; espaco: boolean };

type Arraste = { ids: string[]; origem: Caixa; no: Konva.Node; cancelado: boolean };

/** Props (por camada) e tokens (por cima), com seleção, arraste e as alças de girar e redimensionar. */
export function CamadaObjetos({ mapa, espaco }: Props) {
  const selecao = useEditorStore((estado) => estado.selecao);
  const transformador = useRef<Konva.Transformer>(null);
  const arraste = useRef<Arraste | null>(null);
  const px = mapa.grid.pxPorQuadrado;

  const livres = useMemo(() => selecionaveis(mapa), [mapa]);
  const selecionados = useMemo(() => selecaoValida(mapa, selecao), [mapa, selecao]);
  const objetos: (Prop | Token)[] = useMemo(() => [...propsEmOrdem(mapa), ...mapa.tokens], [mapa]);

  // As alças acompanham os nós selecionados (o nó muda quando a imagem termina de carregar).
  useEffect(() => {
    const alcas = transformador.current;
    const camada = alcas?.getLayer();
    if (!alcas || !camada) return;
    const nos = selecionados.flatMap((id) => camada.findOne(`#${CSS.escape(id)}`) ?? []);
    alcas.nodes(nos);
    camada.batchDraw();
  });

  // Esc no meio do arraste: o comando "Limpar seleção" desfaz a prévia; aqui o Konva para de arrastar.
  useEffect(() => {
    const aoApertar = (evento: KeyboardEvent) => {
      if (evento.key !== 'Escape' || !arraste.current) return;
      arraste.current.cancelado = true;
      arraste.current.no.stopDrag();
    };
    window.addEventListener('keydown', aoApertar);
    return () => window.removeEventListener('keydown', aoApertar);
  }, []);

  const caixaDe = (id: string): Caixa | undefined => objetos.find((objeto) => objeto.id === id);

  const aoApertar = (id: string, evento: Konva.KonvaEventObject<MouseEvent>) => {
    if (evento.evt.button !== 0 || espaco) return;
    const { selecao: atual, selecionar } = useEditorStore.getState();
    selecionar(clicarObjeto(selecaoValida(mapa, atual), id, evento.evt.shiftKey));
  };

  const aoComecarArraste = (id: string, evento: Konva.KonvaEventObject<DragEvent>) => {
    const origem = caixaDe(id);
    if (!origem) return;
    const ids = selecaoValida(mapa, useEditorStore.getState().selecao);
    arraste.current = { ids: ids.includes(id) ? ids : [id], origem, no: evento.target, cancelado: false };
  };

  const aoArrastar = (evento: Konva.KonvaEventObject<DragEvent>) => {
    const gesto = arraste.current;
    if (!gesto || gesto.cancelado) return;
    const no = evento.target;
    const { dx, dy } = deslocamentoDoArraste(
      gesto.origem,
      { x: no.x() / px, y: no.y() / px },
      !evento.evt.altKey,
    );
    no.position({ x: (gesto.origem.x + dx) * px, y: (gesto.origem.y + dy) * px });
    useMapaStore.getState().previa((base) => moverObjetos(base, gesto.ids, dx, dy));
  };

  const aoSoltar = (evento: Konva.KonvaEventObject<DragEvent>) => {
    const gesto = arraste.current;
    arraste.current = null;
    if (!gesto) return;
    if (gesto.cancelado) {
      // Volta o nó para onde o modelo diz (o modelo já voltou com o Esc).
      evento.target.position({ x: gesto.origem.x * px, y: gesto.origem.y * px });
      return;
    }
    useMapaStore.getState().confirmarPrevia();
  };

  const aoTransformar = (evento: Konva.KonvaEventObject<Event>) => {
    const alcas = transformador.current;
    if (!alcas) return;
    const encaixar = !(evento.evt instanceof MouseEvent && evento.evt.altKey);
    const mudancas: Record<string, MudancaObjeto> = {};
    for (const no of alcas.nodes()) {
      const caixa = caixaDe(no.id());
      if (!caixa) continue;
      mudancas[no.id()] = mudancaDaTransformacao(
        caixa,
        { x: no.x(), y: no.y(), rotacao: no.rotation(), escalaX: no.scaleX(), escalaY: no.scaleY() },
        px,
        encaixar,
      );
      no.scale({ x: 1, y: 1 });
    }
    useMapaStore.getState().alterar((atual) => atualizarObjetos(atual, mudancas));
  };

  const corSelecao = corDoTema('--cor-selecao');

  return (
    <>
      {objetos.map((objeto) => {
        const selecionavel = livres.has(objeto.id);
        return (
          <NoObjeto
            key={objeto.id}
            objeto={objeto}
            imagem={mapa.imagens[objeto.imagemId]}
            px={px}
            selecionavel={selecionavel}
            arrastavel={selecionavel && !espaco}
            onApertar={(evento) => aoApertar(objeto.id, evento)}
            onComecarArraste={(evento) => aoComecarArraste(objeto.id, evento)}
            onArrastar={aoArrastar}
            onSoltar={aoSoltar}
          />
        );
      })}
      <Transformer
        ref={transformador}
        rotationSnaps={ANGULOS_RETOS}
        flipEnabled={false}
        borderStroke={corSelecao}
        anchorStroke={corSelecao}
        anchorFill={corDoTema('--cor-painel')}
        boundBoxFunc={(antiga, nova) => {
          const minimo = LADO_MINIMO * px * useEditorStore.getState().camera.zoom;
          return Math.abs(nova.width) < minimo || Math.abs(nova.height) < minimo ? antiga : nova;
        }}
        onTransformEnd={aoTransformar}
      />
    </>
  );
}

type PropsNo = {
  objeto: Prop | Token;
  imagem: Imagem | undefined;
  px: number;
  selecionavel: boolean;
  arrastavel: boolean;
  onApertar: (evento: Konva.KonvaEventObject<MouseEvent>) => void;
  onComecarArraste: (evento: Konva.KonvaEventObject<DragEvent>) => void;
  onArrastar: (evento: Konva.KonvaEventObject<DragEvent>) => void;
  onSoltar: (evento: Konva.KonvaEventObject<DragEvent>) => void;
};

/** Um objeto do mapa: a imagem, ou um retângulo se ela não abrir. Posição no centro. */
function NoObjeto({ objeto, imagem, px, selecionavel, arrastavel, ...eventos }: PropsNo) {
  const carga = useImagem(imagem?.arquivo ?? '');
  const largura = objeto.w * px;
  const altura = objeto.h * px;

  const comum = {
    id: objeto.id,
    x: objeto.x * px,
    y: objeto.y * px,
    width: largura,
    height: altura,
    offsetX: largura / 2,
    offsetY: altura / 2,
    rotation: objeto.rotacao,
    listening: selecionavel,
    draggable: arrastavel,
    onMouseDown: eventos.onApertar,
    onDragStart: eventos.onComecarArraste,
    onDragMove: eventos.onArrastar,
    onDragEnd: eventos.onSoltar,
    onMouseEnter: (evento: Konva.KonvaEventObject<MouseEvent>) => {
      if (arrastavel) evento.target.getStage()?.container().style.setProperty('cursor', 'move');
    },
    onMouseLeave: (evento: Konva.KonvaEventObject<MouseEvent>) => {
      evento.target.getStage()?.container().style.removeProperty('cursor');
    },
  };

  if (carga.estado === 'pronta') return <ImagemKonva {...comum} image={carga.imagem} />;
  return <Rect {...comum} fill={corDoTema('--cor-imagem-faltando')} />;
}
