import { useEffect } from 'react';
import { Group, Image as ImagemKonva, Rect } from 'react-konva';
import { nomeDoArquivo } from '../model/criar';
import type { Mapa } from '../model/esquema';
import { useAvisoStore } from '../store/avisoStore';
import { corDoTema } from './corDoTema';
import { jaAvisada, marcarAvisadas } from './imagensAvisadas';
import { useImagem } from './useImagem';

type Props = { mapa: Mapa };

/** Fundo do mapa, em pixels do mapa: cor, textura repetida, imagem esticada na grade ou mapas lado a lado. */
export function CamadaFundo({ mapa }: Props) {
  const { background, grid } = mapa;
  const largura = grid.colunas * grid.pxPorQuadrado;
  const altura = grid.linhas * grid.pxPorQuadrado;

  if (background.tipo === 'cor') {
    return <Rect width={largura} height={altura} fill={background.cor} listening={false} />;
  }

  if (background.tipo === 'mosaico') {
    const lado = grid.pxPorQuadrado;
    return (
      <Group listening={false}>
        <Rect width={largura} height={altura} fill={background.cor} />
        {background.partes.map((parte, i) => {
          const imagem = mapa.imagens[parte.imagemId];
          const medidas = { largura: parte.colunas * lado, altura: parte.linhas * lado };
          return (
            <Group key={i} x={parte.x * lado} y={parte.y * lado}>
              {imagem ? (
                <FundoComImagem caminho={imagem.arquivo} {...medidas} ladoTextura={null} />
              ) : (
                <ImagemFaltando {...medidas} />
              )}
            </Group>
          );
        })}
      </Group>
    );
  }

  const imagem = mapa.imagens[background.imagemId];
  if (!imagem) return <ImagemFaltando largura={largura} altura={altura} />;

  return (
    <FundoComImagem
      caminho={imagem.arquivo}
      largura={largura}
      altura={altura}
      // Textura: cada repetição cobre `quadrados` quadrados.
      ladoTextura={background.tipo === 'textura' ? background.quadrados * grid.pxPorQuadrado : null}
    />
  );
}

type PropsImagem = { caminho: string; largura: number; altura: number; ladoTextura: number | null };

function FundoComImagem({ caminho, largura, altura, ladoTextura }: PropsImagem) {
  const carga = useImagem(caminho);
  const avisar = useAvisoStore((estado) => estado.avisar);

  useEffect(() => {
    if (carga.estado === 'erro' && !jaAvisada(caminho)) {
      marcarAvisadas([caminho]);
      avisar('erro', `Não foi possível abrir a imagem do fundo "${nomeDoArquivo(caminho)}".`);
    }
  }, [carga.estado, caminho, avisar]);

  if (carga.estado !== 'pronta') {
    return <ImagemFaltando largura={largura} altura={altura} />;
  }

  const { imagem } = carga;
  if (ladoTextura === null) {
    return <ImagemKonva image={imagem} width={largura} height={altura} listening={false} />;
  }
  return (
    <Rect
      width={largura}
      height={altura}
      fillPatternImage={imagem}
      fillPatternRepeat="repeat"
      fillPatternScale={{ x: ladoTextura / imagem.width, y: ladoTextura / imagem.height }}
      listening={false}
    />
  );
}

/** Lugar do fundo enquanto a imagem carrega ou quando ela não abre. */
function ImagemFaltando({ largura, altura }: { largura: number; altura: number }) {
  return <Rect width={largura} height={altura} fill={corDoTema('--cor-imagem-faltando')} listening={false} />;
}
