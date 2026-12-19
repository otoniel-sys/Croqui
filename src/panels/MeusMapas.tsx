import { Star, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState } from '../components/ui/Estados';
import { IconButton } from '../components/ui/IconButton';
import { Input } from '../components/ui/Input';
import { filtrarMapas, pastaDoMapa } from '../biblioteca/meusMapas';
import { abrirArquivo } from '../projeto/acoes';
import { useBibliotecaStore } from '../store/bibliotecaStore';
import css from './Biblioteca.module.css';

/** Aba Meus mapas: os mapas salvos ou abertos, com busca e favoritos. Clicar abre o mapa. */
export function MeusMapas() {
  const mapas = useBibliotecaStore((estado) => estado.mapas);
  const favoritos = useBibliotecaStore((estado) => estado.favoritos);
  const { alternarFavorito, esquecerMapa } = useBibliotecaStore.getState();
  const [busca, setBusca] = useState('');
  const [soFavoritos, setSoFavoritos] = useState(false);

  const lista = useMemo(
    () => filtrarMapas(mapas, busca, soFavoritos, favoritos),
    [mapas, busca, soFavoritos, favoritos],
  );

  if (mapas.length === 0) {
    return <EmptyState titulo="Nenhum mapa ainda" texto="Os mapas que você salvar ou abrir aparecem aqui." />;
  }

  return (
    <>
      <div className={css.busca}>
        <Input
          rotulo="Buscar em Meus mapas"
          rotuloOculto
          type="search"
          placeholder="Buscar…"
          value={busca}
          onChange={(evento) => setBusca(evento.target.value)}
        />
        <IconButton
          icone={Star}
          rotulo="Mostrar só favoritos"
          ativo={soFavoritos}
          onClick={() => setSoFavoritos(!soFavoritos)}
        />
      </div>

      {lista.length > 0 ? (
        <ul className={css.mapas}>
          {lista.map((mapa) => {
            const favorito = favoritos.has(mapa.caminho);
            return (
              <li key={mapa.caminho} className={css.mapa}>
                <button
                  type="button"
                  className={css.mapaAbrir}
                  title={mapa.caminho}
                  onClick={() => void abrirArquivo(mapa.caminho)}
                >
                  <span className={css.mapaNome}>{mapa.nome}</span>
                  <span className={css.mapaPasta}>{pastaDoMapa(mapa.caminho)}</span>
                </button>
                <IconButton
                  icone={Star}
                  rotulo={favorito ? 'Tirar dos favoritos' : 'Favoritar'}
                  ativo={favorito}
                  onClick={() => alternarFavorito(mapa.caminho)}
                />
                <IconButton icone={X} rotulo="Remover da lista" onClick={() => esquecerMapa(mapa.caminho)} />
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          titulo={soFavoritos && !busca.trim() ? 'Nenhum mapa favorito' : 'Nada encontrado'}
          texto={
            soFavoritos && !busca.trim()
              ? 'Clique na estrela de um mapa para guardá-lo aqui.'
              : `Nenhum mapa com "${busca.trim()}".`
          }
        />
      )}
    </>
  );
}
