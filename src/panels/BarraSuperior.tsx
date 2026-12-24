import { useCallback, useState } from 'react';
import { Marca } from '../components/marca/Marca';
import { ContextMenu, type ItemMenu } from '../components/ui/ContextMenu';
import { IconButton } from '../components/ui/IconButton';
import { comando, type ComandoId } from '../editor/comandos';
import { useEditorStore } from '../store/editorStore';
import { useUiStore } from '../store/uiStore';
import css from './BarraSuperior.module.css';

type Grupo = readonly ComandoId[];

const MENUS: readonly { nome: string; grupos: readonly Grupo[] }[] = [
  { nome: 'Arquivo', grupos: [['novo', 'abrir'], ['importarPasta'], ['salvar', 'salvarComo']] },
  {
    nome: 'Editar',
    grupos: [
      ['desfazer', 'refazer'],
      ['duplicar', 'excluir'],
      ['girarDireita', 'girarEsquerda'],
      ['paraFrente', 'paraTras'],
    ],
  },
  { nome: 'IA', grupos: [['gerarMapa', 'gerarDeNovo'], ['lerBanco'], ['configuracoesIa']] },
  { nome: 'Ferramentas', grupos: [['selecionar', 'nevoa']] },
  { nome: 'Exibir', grupos: [['grade', 'enquadrar'], ['painelEsquerdo', 'painelDireito']] },
];

const FERRAMENTAS: readonly Grupo[] = [
  ['novo', 'abrir', 'salvar'],
  ['desfazer', 'refazer'],
  ['selecionar', 'nevoa'],
  ['girarEsquerda', 'girarDireita', 'duplicar', 'excluir'],
  ['grade', 'enquadrar'],
];

function itensDoMenu(grupos: readonly Grupo[]): ItemMenu[] {
  return grupos.flatMap((grupo, indice): ItemMenu[] => [
    ...(indice > 0 ? [{ tipo: 'separador' as const }] : []),
    ...grupo.map((id) => {
      const { rotulo, atalho, executar, ativo } = comando(id);
      // Calculado ao abrir o menu: Gerar de novo depende do mapa aberto.
      return { tipo: 'acao' as const, rotulo, atalho, executar: ativo?.() === false ? undefined : executar };
    }),
  ]);
}

function BotaoComando({ id, ativo }: { id: ComandoId; ativo?: boolean }) {
  const { icone, rotulo, atalho, executar } = comando(id);
  return (
    <IconButton
      icone={icone}
      rotulo={rotulo}
      atalho={atalho}
      onClick={executar}
      desativado={!executar}
      ativo={ativo}
    />
  );
}

type MenuAberto = { indice: number; x: number; y: number };

export function BarraSuperior() {
  const [aberto, setAberto] = useState<MenuAberto | null>(null);
  const paineis = useUiStore((estado) => estado.paineis);
  const gradeVisivel = useEditorStore((estado) => estado.gradeVisivel);
  const fechar = useCallback(() => setAberto(null), []);

  const abrir = (indice: number, botao: HTMLElement) => {
    const { left, bottom } = botao.getBoundingClientRect();
    setAberto({ indice, x: left, y: bottom });
  };

  const menu = aberto && MENUS[aberto.indice];

  return (
    <header className={css.topo}>
      <nav className={css.menus} aria-label="Menu principal">
        <span className={css.marca}>
          <Marca />
        </span>
        {MENUS.map(({ nome }, indice) => (
          <button
            key={nome}
            type="button"
            className={css.menu}
            aria-haspopup="menu"
            aria-expanded={aberto?.indice === indice}
            // Sem isto, o clique fecharia o menu e o abriria de novo.
            onPointerDown={(evento) => {
              if (aberto?.indice === indice) evento.nativeEvent.stopPropagation();
            }}
            onClick={(evento) => {
              if (aberto?.indice === indice) fechar();
              else abrir(indice, evento.currentTarget);
            }}
            onPointerEnter={(evento) => {
              if (aberto && aberto.indice !== indice) abrir(indice, evento.currentTarget);
            }}
          >
            {nome}
          </button>
        ))}
      </nav>

      <div className={css.ferramentas} role="toolbar" aria-label="Ferramentas">
        {FERRAMENTAS.map((grupo) => (
          <div key={grupo[0]} className={css.grupo}>
            {grupo.map((id) => (
              <BotaoComando key={id} id={id} ativo={id === 'grade' ? gradeVisivel : undefined} />
            ))}
          </div>
        ))}
        <div className={css.grupoFinal}>
          <BotaoComando id="painelEsquerdo" ativo={paineis.esquerdo.aberto} />
          <BotaoComando id="painelDireito" ativo={paineis.direito.aberto} />
        </div>
      </div>

      {aberto && menu && (
        <ContextMenu
          key={menu.nome}
          rotulo={menu.nome}
          x={aberto.x}
          y={aberto.y}
          itens={itensDoMenu(menu.grupos)}
          onFechar={fechar}
        />
      )}
    </header>
  );
}
