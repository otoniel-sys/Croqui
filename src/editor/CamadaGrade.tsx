import { Rect, Shape } from 'react-konva';
import type { Grade } from '../model/esquema';
import { corDoTema } from './corDoTema';

/** Abaixo deste tamanho na tela, em pixels, as linhas embolam e a grade some. */
const QUADRADO_MINIMO_VISIVEL = 6;

type Props = { grid: Grade; zoom: number; visivel: boolean };

/** Linhas da grade e contorno do mapa. Sempre com 1 pixel de tela, qualquer que seja o zoom. */
export function CamadaGrade({ grid, zoom, visivel }: Props) {
  const { colunas, linhas, pxPorQuadrado: px } = grid;
  const largura = colunas * px;
  const altura = linhas * px;
  const linhaFina = 1 / zoom;
  const mostrarLinhas = visivel && px * zoom >= QUADRADO_MINIMO_VISIVEL;

  return (
    <>
      {mostrarLinhas && (
        <Shape
          stroke={corDoTema('--cor-grade')}
          strokeWidth={linhaFina}
          listening={false}
          perfectDrawEnabled={false}
          sceneFunc={(ctx, forma) => {
            ctx.beginPath();
            for (let c = 1; c < colunas; c++) {
              ctx.moveTo(c * px, 0);
              ctx.lineTo(c * px, altura);
            }
            for (let l = 1; l < linhas; l++) {
              ctx.moveTo(0, l * px);
              ctx.lineTo(largura, l * px);
            }
            ctx.strokeShape(forma);
          }}
        />
      )}
      <Rect
        width={largura}
        height={altura}
        stroke={corDoTema('--cor-borda-mapa')}
        strokeWidth={linhaFina}
        listening={false}
      />
    </>
  );
}
