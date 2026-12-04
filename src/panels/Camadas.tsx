import { ChevronDown, ChevronUp, Eye, EyeOff, Lock, Plus, Trash2, Unlock } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '../components/ui/Estados';
import { IconButton } from '../components/ui/IconButton';
import { Panel } from '../components/ui/Panel';
import { camadaAtivaValida, nomeDaNovaCamada } from '../editor/objetos';
import { novaCamada } from '../model/criar';
import type { Camada, Mapa } from '../model/esquema';
import { adicionarCamada, atualizarCamada, excluirCamada, moverCamada, type MudancaCamada } from '../model/operacoes';
import { useEditorStore } from '../store/editorStore';
import { useMapa, useMapaStore } from '../store/mapaStore';
import css from './Camadas.module.css';

const alterar = (operacao: (mapa: Mapa) => Mapa) => useMapaStore.getState().alterar(operacao);
const mudarCamada = (id: string, mudanca: MudancaCamada) => alterar((mapa) => atualizarCamada(mapa, id, mudanca));

export function Camadas() {
  const mapa = useMapa();
  const camadaAtiva = useEditorStore((estado) => estado.camadaAtiva);

  if (!mapa) {
    return (
      <Panel titulo="Camadas">
        <EmptyState titulo="Sem camadas" texto="Abra ou crie um mapa para ver as camadas dele." />
      </Panel>
    );
  }

  const ativa = camadaAtivaValida(mapa, camadaAtiva);
  const total = mapa.camadas.length;

  const criar = () => {
    const camada = novaCamada(nomeDaNovaCamada(mapa));
    alterar((atual) => adicionarCamada(atual, camada));
    useEditorStore.getState().definirCamadaAtiva(camada.id);
  };

  return (
    <Panel titulo="Camadas" acoes={<IconButton icone={Plus} rotulo="Nova camada" onClick={criar} />}>
      <p className={css.tokens}>Tokens ficam sempre por cima.</p>
      <ul className={css.lista} aria-label="Camadas, de cima para baixo">
        {/* De cima para baixo: a última camada da lista é a de cima. */}
        {mapa.camadas
          .map((camada, indice) => ({ camada, indice }))
          .reverse()
          .map(({ camada, indice }) => (
            <LinhaCamada
              key={camada.id}
              camada={camada}
              ativa={camada.id === ativa}
              noTopo={indice === total - 1}
              noFundo={indice === 0}
              unica={total === 1}
              indice={indice}
            />
          ))}
      </ul>
    </Panel>
  );
}

type PropsLinha = {
  camada: Camada;
  ativa: boolean;
  noTopo: boolean;
  noFundo: boolean;
  unica: boolean;
  indice: number;
};

function LinhaCamada({ camada, ativa, noTopo, noFundo, unica, indice }: PropsLinha) {
  const [renomeando, setRenomeando] = useState(false);
  const { id, nome, visivel, travada } = camada;

  const renomear = (novo: string) => {
    setRenomeando(false);
    if (novo.trim()) mudarCamada(id, { nome: novo.trim() });
  };

  return (
    <li className={css.linha} aria-current={ativa || undefined}>
      {renomeando ? (
        <input
          className={css.entrada}
          aria-label={`Novo nome de ${nome}`}
          defaultValue={nome}
          autoFocus
          onBlur={(evento) => renomear(evento.target.value)}
          onKeyDown={(evento) => {
            if (evento.key === 'Enter') renomear(evento.currentTarget.value);
            if (evento.key === 'Escape') {
              evento.stopPropagation();
              setRenomeando(false);
            }
          }}
        />
      ) : (
        <button
          type="button"
          className={css.nome}
          title={`${nome}\nClique para usar nos props novos; duplo clique para renomear.`}
          onClick={() => useEditorStore.getState().definirCamadaAtiva(id)}
          onDoubleClick={() => setRenomeando(true)}
        >
          {nome}
        </button>
      )}
      <IconButton
        icone={visivel ? Eye : EyeOff}
        rotulo={visivel ? 'Ocultar camada' : 'Mostrar camada'}
        ativo={!visivel}
        onClick={() => mudarCamada(id, { visivel: !visivel })}
      />
      <IconButton
        icone={travada ? Lock : Unlock}
        rotulo={travada ? 'Destravar camada' : 'Travar camada'}
        ativo={travada}
        onClick={() => mudarCamada(id, { travada: !travada })}
      />
      <IconButton
        icone={ChevronUp}
        rotulo="Subir camada"
        desativado={noTopo}
        onClick={() => alterar((mapa) => moverCamada(mapa, id, indice + 1))}
      />
      <IconButton
        icone={ChevronDown}
        rotulo="Descer camada"
        desativado={noFundo}
        onClick={() => alterar((mapa) => moverCamada(mapa, id, indice - 1))}
      />
      <IconButton
        icone={Trash2}
        rotulo={unica ? 'O mapa precisa de pelo menos uma camada' : 'Excluir camada e os props dela'}
        desativado={unica}
        onClick={() => alterar((mapa) => excluirCamada(mapa, id))}
      />
    </li>
  );
}
