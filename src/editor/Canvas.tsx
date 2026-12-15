import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Group, Layer, Stage } from 'react-konva';
import type { Mapa } from '../model/esquema';
import { categoriaDoToken } from '../biblioteca/itens';
import { colocarImagem } from '../model/colocar';
import { useAvisoStore } from '../store/avisoStore';
import { useEditorStore } from '../store/editorStore';
import { useMapaStore } from '../store/mapaStore';
import { TIPO_ARRASTE, lerArraste, type ArrasteImagem } from './arraste';
import { CamadaFundo } from './CamadaFundo';
import { CamadaGrade } from './CamadaGrade';
import { CamadaObjetos } from './CamadaObjetos';
import { fatorDaRoda, quadradoSob, telaParaMapa, zoomNoPonto, type Ponto } from './camera';
import { camadaAtivaValida } from './objetos';
import { atalhosBloqueados } from './useAtalhos';
import css from './Canvas.module.css';

const BOTAO_ESQUERDO = 0;
const BOTAO_DO_MEIO = 1;

/** Diz se a barra de espaço está apertada (espaço + arrastar move a câmera). */
function useEspacoApertado(): boolean {
  const [apertado, setApertado] = useState(false);

  useEffect(() => {
    const aoApertar = (evento: KeyboardEvent) => {
      if (evento.key !== ' ' || atalhosBloqueados(evento)) return;
      evento.preventDefault(); // não rolar a página nem clicar no botão focado
      setApertado(true);
    };
    const aoSoltar = (evento: KeyboardEvent) => {
      if (evento.key === ' ') setApertado(false);
    };
    const aoSairDaJanela = () => setApertado(false);

    window.addEventListener('keydown', aoApertar);
    window.addEventListener('keyup', aoSoltar);
    window.addEventListener('blur', aoSairDaJanela);
    return () => {
      window.removeEventListener('keydown', aoApertar);
      window.removeEventListener('keyup', aoSoltar);
      window.removeEventListener('blur', aoSairDaJanela);
    };
  }, []);

  return apertado;
}

function pontoNaTela(evento: { clientX: number; clientY: number }, elemento: HTMLElement): Ponto {
  const caixa = elemento.getBoundingClientRect();
  return { x: evento.clientX - caixa.left, y: evento.clientY - caixa.top };
}

/**
 * Põe no mapa aberto a imagem arrastada da biblioteca, com o centro em `centro` (em quadrados),
 * e seleciona o objeto novo. Props vão para a camada ativa; tokens ganham a categoria das pastas.
 */
function soltarImagem(imagem: ArrasteImagem, centro: Ponto, encaixar: boolean) {
  const mapa = useMapaStore.getState().historico?.presente;
  if (!mapa) return;
  const editor = useEditorStore.getState();
  const pedido = { arquivo: imagem.arquivo, larguraPx: imagem.larguraPx, alturaPx: imagem.alturaPx };

  let resultado;
  if (imagem.categoria === 'tokens') {
    resultado = colocarImagem(mapa, pedido, centro, {
      como: 'token',
      categoria: categoriaDoToken(imagem.etiquetas),
      encaixar,
    });
  } else {
    const camadaId = camadaAtivaValida(mapa, editor.camadaAtiva);
    const camada = mapa.camadas.find((c) => c.id === camadaId);
    const { avisar } = useAvisoStore.getState();
    if (!camada) {
      avisar('erro', 'Não há camada para colocar o objeto. Crie uma no painel Camadas.');
      return;
    }
    if (camada.travada || !camada.visivel) {
      const estado = camada.travada ? 'travada' : 'oculta';
      avisar('erro', `A camada "${camada.nome}" está ${estado}. Escolha outra no painel Camadas.`);
      return;
    }
    resultado = colocarImagem(mapa, pedido, centro, { como: 'prop', camadaId, encaixar });
  }

  const { mapa: novo, id } = resultado;
  // A camada já foi conferida e o id é novo: se ainda assim nada entrou, é bug.
  if (!id || novo === mapa) {
    console.error('Soltar imagem: o objeto não entrou no mapa', imagem.arquivo);
    useAvisoStore.getState().avisar('erro', 'Não foi possível colocar esta imagem no mapa.');
    return;
  }
  useMapaStore.getState().alterar(() => novo);
  editor.selecionar([id]);
}

/** Canvas do editor: mostra o mapa com zoom (roda) e câmera (espaço ou botão do meio + arrastar). */
export function Canvas({ mapa }: { mapa: Mapa }) {
  const ref = useRef<HTMLDivElement>(null);
  const camera = useEditorStore((estado) => estado.camera);
  const tela = useEditorStore((estado) => estado.tela);
  const gradeVisivel = useEditorStore((estado) => estado.gradeVisivel);
  const espaco = useEspacoApertado();
  const ultimoPonto = useRef<Ponto | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const enquadrado = useRef(false);

  // Acompanha o tamanho do canvas.
  useEffect(() => {
    const elemento = ref.current;
    if (!elemento) return;
    const observador = new ResizeObserver(([entrada]) => {
      if (!entrada) return;
      const { width, height } = entrada.contentRect;
      useEditorStore.getState().definirTela({ largura: Math.floor(width), altura: Math.floor(height) });
    });
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);

  // Enquadra o mapa assim que o tamanho do canvas é conhecido. O canvas é recriado a cada mapa aberto.
  useEffect(() => {
    if (enquadrado.current || tela.largura === 0) return;
    enquadrado.current = true;
    useEditorStore.getState().enquadrarMapa();
  }, [tela]);

  // Zoom na posição do mouse. Precisa de ouvinte nativo para poder cancelar a rolagem.
  useEffect(() => {
    const elemento = ref.current;
    if (!elemento) return;
    const aoRolar = (evento: WheelEvent) => {
      evento.preventDefault();
      const { camera: atual, definirCamera } = useEditorStore.getState();
      const novoZoom = atual.zoom * fatorDaRoda(evento.deltaY);
      definirCamera(zoomNoPonto(atual, novoZoom, pontoNaTela(evento, elemento)));
    };
    elemento.addEventListener('wheel', aoRolar, { passive: false });
    return () => elemento.removeEventListener('wheel', aoRolar);
  }, []);

  const aoApertar = (evento: PointerEvent<HTMLDivElement>) => {
    const moverCamera =
      evento.button === BOTAO_DO_MEIO || (evento.button === BOTAO_ESQUERDO && espaco);
    if (!moverCamera) return;
    evento.preventDefault();
    evento.currentTarget.setPointerCapture(evento.pointerId);
    ultimoPonto.current = { x: evento.clientX, y: evento.clientY };
    setArrastando(true);
  };

  const aoMover = (evento: PointerEvent<HTMLDivElement>) => {
    const { camera: atual, definirCamera, definirQuadradoMouse } = useEditorStore.getState();
    let cameraAtual = atual;
    const anterior = ultimoPonto.current;
    if (anterior) {
      cameraAtual = {
        ...atual,
        x: atual.x + evento.clientX - anterior.x,
        y: atual.y + evento.clientY - anterior.y,
      };
      ultimoPonto.current = { x: evento.clientX, y: evento.clientY };
      definirCamera(cameraAtual);
    }
    const ponto = telaParaMapa(cameraAtual, pontoNaTela(evento, evento.currentTarget));
    definirQuadradoMouse(quadradoSob(ponto, mapa.grid));
  };

  const aoSoltar = () => {
    ultimoPonto.current = null;
    setArrastando(false);
  };

  const cursor = arrastando ? 'arrastando' : espaco ? 'mao' : 'normal';

  return (
    <div
      ref={ref}
      className={css.canvas}
      data-cursor={cursor}
      onPointerDown={aoApertar}
      onPointerMove={aoMover}
      onPointerUp={aoSoltar}
      onPointerCancel={aoSoltar}
      onPointerLeave={() => useEditorStore.getState().definirQuadradoMouse(null)}
      onDragOver={(evento) => {
        if (!evento.dataTransfer.types.includes(TIPO_ARRASTE)) return;
        evento.preventDefault();
        evento.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(evento) => {
        const leitura = lerArraste(evento.dataTransfer);
        if (leitura.tipo === 'ausente') return;
        evento.preventDefault();
        if (leitura.tipo === 'invalido') {
          console.error('Arraste da biblioteca com dados inválidos', leitura.motivo);
          useAvisoStore.getState().avisar('erro', 'Não foi possível colocar esta imagem no mapa.');
          return;
        }
        const ponto = telaParaMapa(useEditorStore.getState().camera, pontoNaTela(evento, evento.currentTarget));
        soltarImagem(leitura.imagem,{ x: ponto.x / mapa.grid.pxPorQuadrado, y: ponto.y / mapa.grid.pxPorQuadrado }, !evento.altKey);
      }}
      // O botão do meio abriria a rolagem automática do navegador.
      onMouseDown={(evento) => {
        if (evento.button === BOTAO_DO_MEIO) evento.preventDefault();
      }}
    >
      {tela.largura > 0 && (
        <Stage
          width={tela.largura}
          height={tela.altura}
          // Clique no vazio (fora de qualquer objeto) limpa a seleção.
          onMouseDown={(evento) => {
            if (evento.evt.button === BOTAO_ESQUERDO && !espaco && evento.target === evento.target.getStage()) {
              useEditorStore.getState().selecionar([]);
            }
          }}
        >
          <Layer>
            <Group x={camera.x} y={camera.y} scaleX={camera.zoom} scaleY={camera.zoom}>
              <CamadaFundo mapa={mapa} />
              <CamadaObjetos mapa={mapa} espaco={espaco} />
              <CamadaGrade grid={mapa.grid} zoom={camera.zoom} visivel={gradeVisivel} />
            </Group>
          </Layer>
        </Stage>
      )}
    </div>
  );
}
