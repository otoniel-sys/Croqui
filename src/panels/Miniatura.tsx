import { ImageOff, Star } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { criarFila } from '../biblioteca/fila';
import { escreverArraste } from '../editor/arraste';
import type { ItemBiblioteca } from '../biblioteca/itens';
import { enderecoMiniatura } from '../platform/biblioteca';
import { Tooltip } from '../components/ui/Tooltip';
import css from './Biblioteca.module.css';

/** No máximo 3 miniaturas sendo criadas ao mesmo tempo, para não travar o disco. */
const fila = criarFila(3);

type Carga = { caminho: string } & ({ url: string } | { erro: true });

/** Pede a miniatura só quando o item aparece na tela. */
function useMiniatura(caminho: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [visivel, setVisivel] = useState(false);
  const [carga, setCarga] = useState<Carga | null>(null);

  useEffect(() => {
    const elemento = ref.current;
    if (!elemento) return;
    const observador = new IntersectionObserver(([entrada]) => {
      if (entrada?.isIntersecting) {
        setVisivel(true);
        observador.disconnect();
      }
    });
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);

  useEffect(() => {
    if (!visivel) return;
    let ativo = true;
    // Item que saiu da tela (busca, troca de aba) antes da vez dele não ocupa a fila.
    fila(() => (ativo ? enderecoMiniatura(caminho) : Promise.reject(new Error('cancelada')))).then(
      (url) => ativo && setCarga({ caminho, url }),
      () => ativo && setCarga({ caminho, erro: true }),
    );
    return () => {
      ativo = false;
    };
  }, [visivel, caminho]);

  const atual = carga?.caminho === caminho ? carga : null;
  return {
    ref,
    url: atual && 'url' in atual ? atual.url : null,
    erro: atual !== null && 'erro' in atual,
    /** O arquivo da miniatura existe mas não abriu. */
    falhou: () => setCarga({ caminho, erro: true }),
  };
}

type Props = {
  item: ItemBiblioteca;
  favorito: boolean;
  onFavoritar: () => void;
  /** Sem esta função, a miniatura não é clicável. */
  onAbrir?: () => void;
  /** Tokens e props podem ser arrastados para o mapa. */
  arrastavel?: boolean;
  /** Selo pequeno no canto (o local já foi lido), com a explicação no tooltip. */
  marca?: { texto: string; dica: string };
  /** Clique direito: abre o menu do item nesse ponto da tela. */
  onMenu?: (x: number, y: number) => void;
};

export function Miniatura({ item, favorito, onFavoritar, onAbrir, arrastavel = false, marca, onMenu }: Props) {
  const { ref, url, erro, falhou } = useMiniatura(item.caminho);

  const imagem = url ? (
    <img src={url} alt="" draggable={false} onError={falhou} />
  ) : erro ? (
    <ImageOff size={20} aria-label="Miniatura indisponível" />
  ) : null;

  return (
    <div
      ref={ref}
      className={css.item}
      title={`${item.nome}\n${item.larguraPx} × ${item.alturaPx} px`}
      onContextMenu={
        onMenu &&
        ((evento) => {
          evento.preventDefault();
          onMenu(evento.clientX, evento.clientY);
        })
      }
    >
      {onAbrir ? (
        <button type="button" className={css.miniatura} onClick={onAbrir} aria-label={`Abrir ${item.nome}`}>
          {imagem}
        </button>
      ) : (
        <div
          className={css.miniatura}
          draggable={arrastavel}
          data-arrastavel={arrastavel || undefined}
          onDragStart={(evento) => {
            if (item.categoria === 'mapas') return;
            escreverArraste(evento.dataTransfer, {
              arquivo: item.caminho,
              larguraPx: item.larguraPx,
              alturaPx: item.alturaPx,
              categoria: item.categoria,
              etiquetas: item.etiquetas,
            });
          }}
        >
          {imagem}
        </div>
      )}
      <button
        type="button"
        className={css.estrela}
        aria-pressed={favorito}
        aria-label={favorito ? `Tirar ${item.nome} dos favoritos` : `Favoritar ${item.nome}`}
        onClick={onFavoritar}
      >
        <Star size={14} fill={favorito ? 'currentColor' : 'none'} aria-hidden />
      </button>
      {marca && (
        <span className={css.marca}>
          <Tooltip texto={marca.dica}>
            <span className={css.textoMarca}>{marca.texto}</span>
          </Tooltip>
        </span>
      )}
      <span className={css.nome}>{item.nome}</span>
    </div>
  );
}
