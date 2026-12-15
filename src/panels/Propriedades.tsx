import { EmptyState } from '../components/ui/Estados';
import { IconButton } from '../components/ui/IconButton';
import { Input } from '../components/ui/Input';
import { NumberInput } from '../components/ui/NumberInput';
import { Panel } from '../components/ui/Panel';
import { Select } from '../components/ui/Select';
import { useRascunho } from '../components/ui/useRascunho';
import { comando, type ComandoId } from '../editor/comandos';
import { selecaoValida } from '../editor/objetos';
import { GRADE_MAX, type CategoriaToken, type Mapa, type Prop, type Token } from '../model/esquema';
import { atualizarObjetos, moverParaCamada, TAMANHO_MINIMO, type MudancaObjeto } from '../model/operacoes';
import { useEditorStore } from '../store/editorStore';
import { useMapa, useMapaStore } from '../store/mapaStore';
import css from './Propriedades.module.css';

const ACOES: readonly ComandoId[] = ['girarEsquerda', 'girarDireita', 'duplicar', 'paraTras', 'paraFrente', 'excluir'];

const CATEGORIAS: readonly { valor: CategoriaToken; rotulo: string }[] = [
  { valor: 'jogador', rotulo: 'Jogador' },
  { valor: 'npc', rotulo: 'NPC' },
  { valor: 'criatura', rotulo: 'Criatura' },
  { valor: 'item', rotulo: 'Item' },
];

const alterarObjeto = (id: string, mudanca: MudancaObjeto) =>
  useMapaStore.getState().alterar((mapa) => atualizarObjetos(mapa, { [id]: mudanca }));

export function Propriedades() {
  const mapa = useMapa();
  const selecao = useEditorStore((estado) => estado.selecao);
  const ids = mapa ? selecaoValida(mapa, selecao) : [];

  return (
    <Panel titulo="Propriedades">
      {!mapa || ids.length === 0 ? (
        <EmptyState titulo="Nada selecionado" texto="Clique em um objeto do mapa para editá-lo." />
      ) : ids.length === 1 && ids[0] ? (
        <UmObjeto key={ids[0]} mapa={mapa} id={ids[0]} />
      ) : (
        <div className={css.corpo}>
          <p className={css.contagem}>{ids.length} objetos selecionados</p>
          <Acoes />
        </div>
      )}
    </Panel>
  );
}

function Acoes() {
  return (
    <div className={css.acoes} role="toolbar" aria-label="Ações da seleção">
      {ACOES.map((id) => {
        const { icone, rotulo, atalho, executar } = comando(id);
        return <IconButton key={id} icone={icone} rotulo={rotulo} atalho={atalho} onClick={executar} />;
      })}
    </div>
  );
}

function UmObjeto({ mapa, id }: { mapa: Mapa; id: string }) {
  const token = mapa.tokens.find((t) => t.id === id);
  const prop = mapa.props.find((p) => p.id === id);
  const objeto: Token | Prop | undefined = token ?? prop;
  if (!objeto) return null;

  const mudar = (mudanca: MudancaObjeto) => alterarObjeto(id, mudanca);
  const { colunas, linhas } = mapa.grid;

  return (
    <div className={css.corpo}>
      <TextoAoConfirmar rotulo="Nome" valor={objeto.nome} obrigatorio onConfirmar={(nome) => mudar({ nome })} />

      <div className={css.dupla}>
        <NumberInput rotulo="X" valor={objeto.x} min={0} max={colunas} passo={0.5} onChange={(x) => mudar({ x })} />
        <NumberInput rotulo="Y" valor={objeto.y} min={0} max={linhas} passo={0.5} onChange={(y) => mudar({ y })} />
        <NumberInput
          rotulo="Largura"
          valor={objeto.w}
          min={TAMANHO_MINIMO}
          max={GRADE_MAX}
          passo={0.5}
          onChange={(w) => mudar({ w })}
        />
        <NumberInput
          rotulo="Altura"
          valor={objeto.h}
          min={TAMANHO_MINIMO}
          max={GRADE_MAX}
          passo={0.5}
          onChange={(h) => mudar({ h })}
        />
      </div>
      <NumberInput
        rotulo="Rotação (graus)"
        valor={objeto.rotacao}
        // Sem limites: o modelo normaliza (450 vira 90, -90 vira 270), então as setas dão a volta.
        passo={90}
        onChange={(rotacao) => mudar({ rotacao })}
      />

      {token && (
        <>
          <Select
            rotulo="Categoria"
            valor={token.categoria}
            opcoes={CATEGORIAS}
            onChange={(categoria) => mudar({ categoria })}
          />
          <TextoAoConfirmar
            rotulo="Descrição"
            valor={token.descricao}
            onConfirmar={(descricao) => mudar({ descricao })}
          />
        </>
      )}
      {prop && (
        <Select
          rotulo="Camada"
          valor={prop.camadaId}
          opcoes={[...mapa.camadas].reverse().map((camada) => ({ valor: camada.id, rotulo: camada.nome }))}
          onChange={(camadaId) => useMapaStore.getState().alterar((atual) => moverParaCamada(atual, [id], camadaId))}
        />
      )}

      <Acoes />
    </div>
  );
}

type PropsTexto = { rotulo: string; valor: string; obrigatorio?: boolean; onConfirmar: (valor: string) => void };

/**
 * Campo de texto que grava ao sair, com Enter ou se o painel trocar (um passo no histórico), não a
 * cada letra. `obrigatorio`: texto vazio volta ao valor anterior (o nome vira o Nickname no TTS).
 */
function TextoAoConfirmar({ rotulo, valor, obrigatorio = false, onConfirmar }: PropsTexto) {
  const { rascunho, mudar, confirmar, descartar } = useRascunho((texto) => {
    const limpo = obrigatorio ? texto.trim() : texto;
    if (obrigatorio && limpo === '') return;
    if (limpo !== valor) onConfirmar(limpo);
  });
  return (
    <Input
      rotulo={rotulo}
      value={rascunho ?? valor}
      onChange={(evento) => mudar(evento.target.value)}
      onBlur={() => confirmar()}
      onKeyDown={(evento) => {
        if (evento.key === 'Enter') confirmar();
        // Esc com texto digitado só desfaz o texto (sem limpar a seleção).
        if (evento.key === 'Escape' && rascunho !== null) {
          evento.stopPropagation();
          descartar();
        }
      }}
    />
  );
}
