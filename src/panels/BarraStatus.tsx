import { useBancoStore } from '../store/bancoStore';
import { useEditorStore } from '../store/editorStore';
import { useMapa, useTemAlteracoes } from '../store/mapaStore';
import { useUiStore } from '../store/uiStore';
import css from './BarraStatus.module.css';

/** Enquanto a IA lê o banco, mesmo com a janela fechada: clicar abre a janela de novo. */
function LeituraEmAndamento() {
  const progresso = useBancoStore((estado) => estado.progresso);
  if (!progresso) return null;
  return (
    <button type="button" className={css.leitura} onClick={() => useUiStore.getState().abrirLerBanco()}>
      Lendo o banco {progresso.feitos}/{progresso.total}
    </button>
  );
}

export function BarraStatus() {
  const mapa = useMapa();
  const zoom = useEditorStore((estado) => estado.camera.zoom);
  const quadrado = useEditorStore((estado) => estado.quadradoMouse);
  const pendente = useTemAlteracoes();

  if (!mapa) {
    return (
      <footer className={css.status}>
        Nenhum mapa aberto
        <LeituraEmAndamento />
      </footer>
    );
  }

  return (
    <footer className={css.status}>
      <span className={css.nome}>{mapa.nome}</span>
      {pendente && <span className={css.naoSalvo}>Não salvo</span>}
      <span>
        {mapa.grid.colunas} × {mapa.grid.linhas} quadrados
      </span>
      {/* Contado a partir de 1, como o usuário conta os quadrados. */}
      {quadrado && (
        <span>
          Coluna {quadrado.coluna + 1}, linha {quadrado.linha + 1}
        </span>
      )}
      <LeituraEmAndamento />
      <span className={css.zoom} title="Zoom (Ctrl+0 enquadra o mapa)">
        {Math.round(zoom * 100)}%
      </span>
    </footer>
  );
}
