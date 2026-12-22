import { FolderPlus, RefreshCw, Star, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../components/ui/Button';
import { ContextMenu } from '../components/ui/ContextMenu';
import { EmptyState, ErrorState, Loading } from '../components/ui/Estados';
import { IconButton } from '../components/ui/IconButton';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Panel } from '../components/ui/Panel';
import { ROTULO_CATEGORIA, filtrarItens, nomeDaPasta, type ItemBiblioteca } from '../biblioteca/itens';
import type { Local } from '../biblioteca/locais';
import { useLocais } from '../biblioteca/useLocais';
import { leituraDoLocal } from '../gerador/leitura';
import { useBancoStore } from '../store/bancoStore';
import type { Categoria, PastaBiblioteca } from '../platform/biblioteca';
import { protegerAlteracoes } from '../projeto/acoes';
import { useBibliotecaStore } from '../store/bibliotecaStore';
import { useUiStore } from '../store/uiStore';
import { MeusMapas } from './MeusMapas';
import { Miniatura } from './Miniatura';
import css from './Biblioteca.module.css';

const CATEGORIAS: readonly Categoria[] = ['mapas', 'tokens', 'props'];

const CONVITE: Record<Categoria, string> = {
  mapas: 'Importe uma pasta do seu PC com battlemaps.',
  tokens: 'Importe uma pasta com tokens de jogadores, NPCs e criaturas.',
  props: 'Importe uma pasta com objetos de cenário em PNG transparente.',
};

export function Biblioteca() {
  const pastas = useBibliotecaStore((estado) => estado.pastas);
  const conteudo = useBibliotecaStore((estado) => estado.conteudo);
  const favoritos = useBibliotecaStore((estado) => estado.favoritos);
  const filtro = useBibliotecaStore((estado) => estado.filtro);
  const aba = useBibliotecaStore((estado) => estado.aba);
  const { importarPasta, carregarPasta, alternarFavorito, definirFiltro, definirAba } = useBibliotecaStore.getState();
  const abrirNovoMapa = useUiStore((estado) => estado.abrirNovoMapa);
  const [removendo, setRemovendo] = useState<PastaBiblioteca | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; item: ItemBiblioteca } | null>(null);
  const locais = useLocais();
  const leituras = useBancoStore((estado) => estado.leituras);
  /** Local lido de cada imagem de mapa (todas as variações do local). */
  const lidoPorImagem = useMemo(() => {
    const lidos = new Map<string, Local>();
    for (const local of locais) {
      if (!leituraDoLocal(local, leituras)) continue;
      for (const { item } of local.variacoes) lidos.set(item.caminho, local);
    }
    return lidos;
  }, [locais, leituras]);
  const menuDoLocal = menu ? lidoPorImagem.get(menu.item.caminho) : undefined;

  const { categoria } = filtro;
  const rotulo = ROTULO_CATEGORIA[categoria];
  const pastasDaAba = pastas.filter((pasta) => pasta.categoria === categoria);
  const estados = pastasDaAba.map((pasta) => ({ pasta, estado: conteudo[pasta.caminho] }));
  const carregando = estados.some(({ estado }) => !estado || estado.estado === 'carregando');

  const itens = useMemo(() => {
    const prontos = Object.values(conteudo).flatMap((estado) => (estado.estado === 'pronta' ? estado.itens : []));
    return filtrarItens(prontos, filtro, favoritos);
  }, [conteudo, filtro, favoritos]);

  const importar = () => void importarPasta(categoria);

  return (
    <Panel
      titulo="Biblioteca"
      acoes={
        <IconButton
          icone={FolderPlus}
          rotulo={`Importar pasta de ${rotulo.toLowerCase()}`}
          atalho="Ctrl+I"
          onClick={importar}
        />
      }
    >
      <div className={css.abas} role="tablist" aria-label="O que mostrar">
        {CATEGORIAS.map((opcao) => (
          <button
            key={opcao}
            type="button"
            role="tab"
            aria-selected={opcao === aba}
            className={css.aba}
            onClick={() => definirAba(opcao)}
          >
            {ROTULO_CATEGORIA[opcao]}
          </button>
        ))}
        <button
          type="button"
          role="tab"
          aria-selected={aba === 'meusMapas'}
          className={`${css.aba} ${css.abaLarga}`}
          onClick={() => definirAba('meusMapas')}
        >
          Meus mapas
        </button>
      </div>

      {aba === 'meusMapas' ? (
        <MeusMapas />
      ) : pastasDaAba.length === 0 ? (
        <EmptyState
          titulo={`Nenhuma pasta de ${rotulo.toLowerCase()}`}
          texto={CONVITE[categoria]}
          acao={<Button onClick={importar}>Importar pasta</Button>}
        />
      ) : (
        <>
          <div className={css.busca}>
            <Input
              rotulo={`Buscar em ${rotulo.toLowerCase()}`}
              rotuloOculto
              type="search"
              placeholder="Buscar…"
              value={filtro.busca}
              onChange={(evento) => definirFiltro({ busca: evento.target.value })}
            />
            <IconButton
              icone={Star}
              rotulo="Mostrar só favoritos"
              ativo={filtro.soFavoritos}
              onClick={() => definirFiltro({ soFavoritos: !filtro.soFavoritos })}
            />
          </div>

          <div className={css.outraPasta}>
            <Button tamanho="sm" variante="ghost" onClick={importar}>
              Importar outra pasta
            </Button>
          </div>

          <div className={css.estados}>
            {carregando && <Loading texto="Lendo a pasta…" />}
            {estados.map(({ pasta, estado }) =>
              estado?.estado === 'erro' ? (
                <ErrorState
                  key={pasta.caminho}
                  titulo={`Não foi possível ler "${nomeDaPasta(pasta.caminho)}"`}
                  texto={estado.mensagem}
                  onTentarDeNovo={() => void carregarPasta(pasta.caminho)}
                />
              ) : null,
            )}
          </div>

          {itens.length > 0 ? (
            <ul className={css.grade}>
              {itens.map((item) => (
                <li key={item.caminho}>
                  <Miniatura
                    item={item}
                    favorito={favoritos.has(item.caminho)}
                    onFavoritar={() => alternarFavorito(item.caminho)}
                    // Mapas abrem o Novo mapa; tokens e props vão para o mapa arrastando.
                    onAbrir={
                      categoria === 'mapas'
                        ? () => protegerAlteracoes(() => abrirNovoMapa(item.caminho))
                        : undefined
                    }
                    arrastavel={categoria !== 'mapas'}
                    marca={
                      categoria === 'mapas' && lidoPorImagem.has(item.caminho)
                        ? { texto: 'Lido', dica: 'A IA já leu este local. Clique direito para rever a leitura.' }
                        : undefined
                    }
                    onMenu={categoria === 'mapas' ? (x, y) => setMenu({ x, y, item }) : undefined}
                  />
                </li>
              ))}
            </ul>
          ) : (
            !carregando && <SemResultado busca={filtro.busca} soFavoritos={filtro.soFavoritos} />
          )}

          <ListaPastas
            pastas={pastasDaAba}
            contar={(caminho) => {
              const estado = conteudo[caminho];
              return estado?.estado === 'pronta' ? estado.itens.length : null;
            }}
            onRecarregar={(caminho) => void carregarPasta(caminho)}
            onRemover={setRemovendo}
          />
        </>
      )}

      {removendo && <ConfirmarRemocao pasta={removendo} onFechar={() => setRemovendo(null)} />}
      {menu && (
        <ContextMenu
          rotulo={menu.item.nome}
          x={menu.x}
          y={menu.y}
          onFechar={() => setMenu(null)}
          itens={[
            {
              tipo: 'acao',
              rotulo: 'Novo mapa com esta imagem',
              executar: () => protegerAlteracoes(() => abrirNovoMapa(menu.item.caminho)),
            },
            {
              tipo: 'acao',
              rotulo: 'Rever leitura',
              executar: menuDoLocal
                ? () => useUiStore.getState().abrirReverLeitura(menuDoLocal.id)
                : undefined,
            },
          ]}
        />
      )}
    </Panel>
  );
}

function SemResultado({ busca, soFavoritos }: { busca: string; soFavoritos: boolean }) {
  if (soFavoritos && !busca.trim()) {
    return (
      <EmptyState
        titulo="Nenhum favorito ainda"
        texto="Clique na estrela de uma imagem para guardá-la aqui."
      />
    );
  }
  if (busca.trim()) {
    return <EmptyState titulo="Nada encontrado" texto={`Nenhuma imagem com "${busca.trim()}".`} />;
  }
  return <EmptyState titulo="Nenhuma imagem" texto="As pastas desta aba não têm arquivos PNG, JPG ou WebP." />;
}

type PropsPastas = {
  pastas: PastaBiblioteca[];
  contar: (caminho: string) => number | null;
  onRecarregar: (caminho: string) => void;
  onRemover: (pasta: PastaBiblioteca) => void;
};

function ListaPastas({ pastas, contar, onRecarregar, onRemover }: PropsPastas) {
  return (
    <section className={css.pastas} aria-label="Pastas">
      <h3 className={css.subtitulo}>Pastas</h3>
      <ul>
        {pastas.map((pasta) => {
          const quantidade = contar(pasta.caminho);
          return (
            <li key={pasta.caminho} className={css.pasta}>
              <span className={css.pastaNome} title={pasta.caminho}>
                {nomeDaPasta(pasta.caminho)}
              </span>
              {quantidade !== null && <span className={css.contagem}>{quantidade}</span>}
              <IconButton icone={RefreshCw} rotulo="Ler a pasta de novo" onClick={() => onRecarregar(pasta.caminho)} />
              <IconButton icone={X} rotulo="Remover da biblioteca" onClick={() => onRemover(pasta)} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ConfirmarRemocao({ pasta, onFechar }: { pasta: PastaBiblioteca; onFechar: () => void }) {
  const remover = () => {
    useBibliotecaStore.getState().removerPasta(pasta.caminho);
    onFechar();
  };
  return (
    <Modal
      titulo="Remover pasta da biblioteca?"
      onFechar={onFechar}
      acoes={
        <>
          <Button onClick={onFechar}>Cancelar</Button>
          <Button variante="danger" onClick={remover}>
            Remover
          </Button>
        </>
      }
    >
      <p>
        A pasta "{nomeDaPasta(pasta.caminho)}" sai da biblioteca. Os arquivos continuam no seu PC, e dá para
        importá-la de novo depois.
      </p>
    </Modal>
  );
}

