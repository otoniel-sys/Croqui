import type Konva from 'konva';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Image as ImagemKonva, Transformer } from 'react-konva';
import { nomeDoArquivo } from '../model/criar';
import type { Imagem, Mapa, Prop, Token } from '../model/esquema';
import { atualizarObjetos, moverObjetos, type MudancaObjeto } from '../model/operacoes';
import { useAvisoStore } from '../store/avisoStore';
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
/** Traço do contorno de um objeto cuja imagem não abriu, em px do mapa. */
const TRACO_ERRO = [12, 8];

type Props = { mapa: Mapa; espaco: boolean };

/**
 * Um arraste em andamento. Com vários selecionados, o Konva arrasta todos os nós, mas só o nó
 * apertado (`no`) decide o deslocamento; os outros seguem a partir das próprias origens.
 */
type Arraste = {
  ids: string[];
  origens: ReadonlyMap<string, Caixa>;
  no: Konva.Node;
  dx: number;
  dy: number;
  /** Já houve prévia (a primeira sai mesmo sem andar, para o Esc saber que há um arraste). */
  movido: boolean;
};

/** Busca um nó pelo id. O seletor `#id` do Konva não aceita ids começados por número. */
const noDoId = (camada: Konva.Container, id: string) => camada.findOne((no: Konva.Node) => no.id() === id);

/** Props (por camada) e tokens (por cima), com seleção, arraste e as alças de girar e redimensionar. */
export function CamadaObjetos({ mapa, espaco }: Props) {
  const selecao = useEditorStore((estado) => estado.selecao);
  const avisar = useAvisoStore((estado) => estado.avisar);
  const transformador = useRef<Konva.Transformer>(null);
  const arraste = useRef<Arraste | null>(null);
  const transformacaoCancelada = useRef(false);
  const arquivosAvisados = useRef(new Set<string>());
  const px = mapa.grid.pxPorQuadrado;

  const livres = useMemo(() => selecionaveis(mapa), [mapa]);
  const selecionados = useMemo(() => selecaoValida(mapa, selecao), [mapa, selecao]);
  const objetos: (Prop | Token)[] = useMemo(() => [...propsEmOrdem(mapa), ...mapa.tokens], [mapa]);
  const caixaDe = (id: string): Caixa | undefined => objetos.find((objeto) => objeto.id === id);

  /** Coloca o nó exatamente onde a caixa diz, sem escala nem inclinação deixadas pelo Konva. */
  const posicionar = (no: Konva.Node, caixa: Caixa) =>
    no.setAttrs({ x: caixa.x * px, y: caixa.y * px, rotation: caixa.rotacao, scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 });

  // As alças acompanham os nós selecionados. Cada objeto usa sempre o mesmo nó (a imagem entra
  // nele quando carrega), então basta religar quando a seleção ou o mapa mudam.
  useEffect(() => {
    const alcas = transformador.current;
    const camada = alcas?.getLayer();
    if (!alcas || !camada) return;
    const nos = selecionados.flatMap((id) => noDoId(camada, id) ?? []);
    if (nos.length !== selecionados.length) {
      console.error('Alças: nó não encontrado para a seleção', selecionados);
    }
    alcas.nodes(nos);
    camada.batchDraw();
  }, [selecionados, objetos]);

  // Esc no meio de um gesto. O comando "Limpar seleção" desfaz a prévia do arraste; aqui o Konva
  // para e os nós voltam para onde o modelo diz. Na fase de captura, para rodar antes do comando.
  useEffect(() => {
    const aoApertar = (evento: KeyboardEvent) => {
      if (evento.key !== 'Escape') return;
      const alcas = transformador.current;
      const camada = alcas?.getLayer();
      if (!alcas || !camada) return;

      const gesto = arraste.current;
      if (gesto) {
        arraste.current = null;
        camada.find((no: Konva.Node) => no.isDragging()).forEach((no) => no.stopDrag());
        for (const [id, origem] of gesto.origens) {
          const no = noDoId(camada, id);
          if (no) posicionar(no, origem);
        }
      }

      if (alcas.isTransforming()) {
        transformacaoCancelada.current = true;
        const nos = alcas.nodes();
        alcas.stopTransform();
        for (const no of nos) {
          const caixa = caixaDe(no.id());
          if (caixa) posicionar(no, caixa);
        }
      }
      camada.batchDraw();
    };
    window.addEventListener('keydown', aoApertar, true);
    return () => window.removeEventListener('keydown', aoApertar, true);
  });

  const aoApertar = (id: string, evento: Konva.KonvaEventObject<MouseEvent>) => {
    if (evento.evt.button !== 0 || espaco) return;
    const { selecao: atual, selecionar } = useEditorStore.getState();
    selecionar(clicarObjeto(selecaoValida(mapa, atual), id, evento.evt.shiftKey));
  };

  const aoComecarArraste = (id: string, evento: Konva.KonvaEventObject<DragEvent>) => {
    // Com vários selecionados, o Konva começa a arrastar os outros nós logo depois: o gesto é do primeiro.
    if (arraste.current) return;
    if (!caixaDe(id)) return;
    const selecionadosAgora = selecaoValida(mapa, useEditorStore.getState().selecao);
    const ids = selecionadosAgora.includes(id) ? selecionadosAgora : [id];
    const origens = new Map(ids.flatMap((outro) => {
      const caixa = caixaDe(outro);
      return caixa ? [[outro, caixa] as const] : [];
    }));
    arraste.current = { ids, origens, no: evento.target, dx: 0, dy: 0, movido: false };
  };

  const aoArrastar = (evento: Konva.KonvaEventObject<DragEvent>) => {
    const gesto = arraste.current;
    if (!gesto) return;
    const no = evento.target;
    if (no === gesto.no) {
      const origem = gesto.origens.get(no.id());
      if (!origem) return;
      const { dx, dy } = deslocamentoDoArraste(origem, { x: no.x() / px, y: no.y() / px }, !evento.evt.altKey);
      if (!gesto.movido || dx !== gesto.dx || dy !== gesto.dy) {
        gesto.movido = true;
        gesto.dx = dx;
        gesto.dy = dy;
        useMapaStore.getState().previa((base) => moverObjetos(base, gesto.ids, dx, dy));
      }
    }
    const origem = gesto.origens.get(no.id());
    if (origem) no.position({ x: (origem.x + gesto.dx) * px, y: (origem.y + gesto.dy) * px });
  };

  const aoSoltar = (evento: Konva.KonvaEventObject<DragEvent>) => {
    const gesto = arraste.current;
    // Sem gesto: foi cancelado com Esc. Nó secundário: espera o nó do gesto terminar.
    if (!gesto || evento.target !== gesto.no) return;
    arraste.current = null;
    const camada = evento.target.getLayer();
    // Os nós ficam onde o modelo vai dizer, mesmo se um quadro do arraste ficou para trás.
    for (const [id, origem] of gesto.origens) {
      const no = camada && noDoId(camada, id);
      if (no) no.position({ x: (origem.x + gesto.dx) * px, y: (origem.y + gesto.dy) * px });
    }
    useMapaStore.getState().confirmarPrevia();
  };

  const aoTransformar = (evento: Konva.KonvaEventObject<Event>) => {
    const alcas = transformador.current;
    if (!alcas) return;
    if (transformacaoCancelada.current) {
      transformacaoCancelada.current = false;
      return;
    }
    const encaixar = !(evento.evt instanceof MouseEvent && evento.evt.altKey);
    const mudancas: Record<string, MudancaObjeto> = {};
    for (const no of alcas.nodes()) {
      const caixa = caixaDe(no.id());
      if (!caixa) {
        console.error('Alças: objeto do nó não existe no mapa', no.id());
        no.setAttrs({ scaleX: 1, scaleY: 1, skewX: 0, skewY: 0 });
        continue;
      }
      const mudanca = mudancaDaTransformacao(
        caixa,
        { x: no.x(), y: no.y(), rotacao: no.rotation(), escalaX: no.scaleX(), escalaY: no.scaleY() },
        px,
        encaixar,
      );
      mudancas[no.id()] = mudanca;
      // O React só reaplica props que mudaram; o nó já fica no lugar encaixado.
      posicionar(no, { ...caixa, ...mudanca });
    }
    useMapaStore.getState().alterar((atual) => atualizarObjetos(atual, mudancas));
  };

  const aoFalharImagem = useCallback(
    (arquivo: string | null, objetoId: string) => {
      if (arquivo === null) {
        console.error('Objeto aponta para uma imagem que não existe no mapa', objetoId);
        return;
      }
      if (arquivosAvisados.current.has(arquivo)) return;
      arquivosAvisados.current.add(arquivo);
      avisar('erro', `Não foi possível abrir a imagem "${nomeDoArquivo(arquivo)}". O arquivo pode ter sido movido ou apagado.`);
    },
    [avisar],
  );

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
            onFalharImagem={aoFalharImagem}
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
  onFalharImagem: (arquivo: string | null, objetoId: string) => void;
};

/**
 * Um objeto do mapa, com a posição no centro. É sempre o mesmo nó: um retângulo enquanto a imagem
 * carrega, a imagem quando ela chega, e um retângulo com contorno tracejado se ela não abrir.
 */
function NoObjeto({ objeto, imagem, px, selecionavel, arrastavel, onFalharImagem, ...eventos }: PropsNo) {
  const arquivo = imagem?.arquivo ?? null;
  const carga = useImagem(arquivo);
  const largura = objeto.w * px;
  const altura = objeto.h * px;

  useEffect(() => {
    if (carga.estado === 'erro') onFalharImagem(arquivo, objeto.id);
  }, [carga.estado, arquivo, objeto.id, onFalharImagem]);

  // O cursor de mover não pode ficar preso se o objeto sumir com o mouse em cima (Del).
  const no = useRef<Konva.Image>(null);
  useEffect(() => {
    const atual = no.current;
    return () => {
      atual?.getStage()?.container().style.removeProperty('cursor');
    };
  }, []);

  const pronta = carga.estado === 'pronta';
  const erro = carga.estado === 'erro';

  return (
    <ImagemKonva
      ref={no}
      id={objeto.id}
      image={pronta ? carga.imagem : undefined}
      fill={pronta ? undefined : corDoTema('--cor-imagem-faltando')}
      stroke={erro ? corDoTema('--cor-perigo') : undefined}
      strokeWidth={erro ? 2 : 0}
      dash={erro ? TRACO_ERRO : undefined}
      x={objeto.x * px}
      y={objeto.y * px}
      width={largura}
      height={altura}
      offsetX={largura / 2}
      offsetY={altura / 2}
      rotation={objeto.rotacao}
      listening={selecionavel}
      draggable={arrastavel}
      onMouseDown={eventos.onApertar}
      onDragStart={eventos.onComecarArraste}
      onDragMove={eventos.onArrastar}
      onDragEnd={eventos.onSoltar}
      onMouseEnter={(evento) => {
        if (arrastavel) evento.target.getStage()?.container().style.setProperty('cursor', 'move');
      }}
      onMouseLeave={(evento) => evento.target.getStage()?.container().style.removeProperty('cursor')}
    />
  );
}
