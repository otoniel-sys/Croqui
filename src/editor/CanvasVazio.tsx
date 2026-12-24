import { useMemo } from 'react';
import { pastaDoMapa, recentes } from '../biblioteca/meusMapas';
import { DesenhoDoMarcador, Marca } from '../components/marca/Marca';
import { Button } from '../components/ui/Button';
import { abrirArquivo } from '../projeto/acoes';
import { useBibliotecaStore } from '../store/bibliotecaStore';
import { comando } from './comandos';
import css from './CanvasVazio.module.css';

/** Planta de uma casa, riscada como um croqui. Cada quadrado do desenho mede 28. */
function Planta() {
  return (
    <svg className={css.planta} viewBox="-2 -2 424 284" aria-hidden>
      {/* Paredes, com vãos onde ficam as portas */}
      <path d="M56 0H0v252h168M196 252h224V0H84M168 0v84M168 112v140M168 140H112M84 140H0M252 140h-28M280 140h140" />
      <path d="M224 140h-56" />
      {/* Portas abertas */}
      <path className={css.fino} d="M56 0v28a28 28 0 0 0 28-28M168 112h28a28 28 0 0 0-28-28M112 140v-28a28 28 0 0 0-28 28M252 140v28a28 28 0 0 0 28-28M168 252v-28a28 28 0 0 1 28 28" />
      {/* Escada */}
      <path className={css.fino} d="M0 196h56M0 210h56M0 224h56M0 238h56M56 196v56" />
      {/* Mesa e cadeiras */}
      <path className={css.fino} d="M308 42h56v42h-56zM322 28h28M322 98h28M294 56v14M378 56v14" />
      {/* Círculo ritual */}
      <g className={css.ritual}>
        <circle cx="350" cy="196" r="38" />
        <circle cx="350" cy="196" r="30" />
        <path d="M350 166l17.6 54.3-46.2-33.6h57.2l-46.2 33.6z" />
      </g>
      {/* O marcador da perícia ao lado do ritual, como num croqui de local de crime */}
      <DesenhoDoMarcador transform="translate(283 215) scale(0.6)" />
    </svg>
  );
}

export function CanvasVazio() {
  const novo = comando('novo');
  const abrir = comando('abrir');
  const mapas = useBibliotecaStore((estado) => estado.mapas);
  const ultimos = useMemo(() => recentes(mapas), [mapas]);

  return (
    <div className={css.canvas}>
      <Marca grande />
      <Planta />
      <p className={css.titulo}>Nenhum mapa aberto</p>
      <div className={css.acoes}>
        <Button variante="primary" onClick={novo.executar} disabled={!novo.executar}>
          {novo.rotulo}
        </Button>
        <Button onClick={abrir.executar} disabled={!abrir.executar}>
          {abrir.rotulo}
        </Button>
      </div>
      {ultimos.length > 0 && (
        <section className={css.recentes} aria-label="Mapas recentes">
          <h2 className={css.subtitulo}>Recentes</h2>
          <ul className={css.lista}>
            {ultimos.map((mapa) => (
              <li key={mapa.caminho}>
                <button
                  type="button"
                  className={css.recente}
                  title={mapa.caminho}
                  onClick={() => void abrirArquivo(mapa.caminho)}
                >
                  <span className={css.recenteNome}>{mapa.nome}</span>
                  <span className={css.recentePasta}>{pastaDoMapa(mapa.caminho)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
