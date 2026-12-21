import { nivelDe, piorJanela, ROTULO_JANELA } from '../ia/cota';
import { useBancoStore } from '../store/bancoStore';
import { useEditorStore } from '../store/editorStore';
import { useMapa, useTemAlteracoes } from '../store/mapaStore';
import { useCotaEmUso } from '../store/useCotaEmUso';
import { useUiStore } from '../store/uiStore';
import css from './BarraStatus.module.css';

/** Enquanto a IA lê o banco, mesmo com a janela fechada: clicar abre a janela de novo. */
function LeituraEmAndamento() {
  const progresso = useBancoStore((estado) => estado.progresso);
  if (!progresso) return null;
  return (
    <button type="button" className={css.leitura} onClick={() => useUiStore.getState().abrirLerBanco()}>
      {progresso.pausa === null ? 'Lendo o banco' : 'Leitura pausada'} {progresso.feitos}/{progresso.total}
    </button>
  );
}

/** Cota da assinatura que lê o banco, pela janela mais usada: clicar abre as Configurações de IA. */
function CotaNaBarra() {
  const emUso = useCotaEmUso();
  const pior = emUso?.cota?.janelas && piorJanela(emUso.cota.janelas);
  if (!emUso || !pior) return null;
  const usado = `${Math.floor(pior.usado)}%`;
  return (
    <button
      type="button"
      className={`${css.cota} ${css[nivelDe(pior.usado)] ?? ''}`}
      title={`Usou ${usado} da ${ROTULO_JANELA[pior.janela]} do ${emUso.nome}`}
      onClick={() => useUiStore.getState().abrirConfiguracoesIa()}
    >
      {emUso.nome} {usado}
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
        <CotaNaBarra />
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
      <CotaNaBarra />
      <span className={css.zoom} title="Zoom (Ctrl+0 enquadra o mapa)">
        {Math.round(zoom * 100)}%
      </span>
    </footer>
  );
}
