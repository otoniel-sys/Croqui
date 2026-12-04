import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Group, Layer, Stage } from 'react-konva';
import type { Mapa } from '../model/esquema';
import { useEditorStore } from '../store/editorStore';
import { CamadaFundo } from './CamadaFundo';
import { CamadaGrade } from './CamadaGrade';
import { CamadaObjetos } from './CamadaObjetos';
import { fatorDaRoda, quadradoSob, telaParaMapa, zoomNoPonto, type Ponto } from './camera';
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
