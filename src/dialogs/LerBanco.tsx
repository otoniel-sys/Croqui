import { useState, type ReactNode } from 'react';
import { Button } from '../components/ui/Button';
import { EmptyState, ErrorState, Loading } from '../components/ui/Estados';
import { Modal } from '../components/ui/Modal';
import type { Local } from '../biblioteca/locais';
import { useLocais } from '../biblioteca/useLocais';
import { ROTULO_PROVEDOR } from '../platform/ia';
import { naoLidos, useBancoStore } from '../store/bancoStore';
import { useBibliotecaStore } from '../store/bibliotecaStore';
import { useUiStore } from '../store/uiStore';
import css from './LerBanco.module.css';

const locaisNoPlural = (n: number) => (n === 1 ? '1 local' : `${n} locais`);
const imagensNoPlural = (n: number) => (n === 1 ? '1 imagem' : `${n} imagens`);

/** Confirmação, progresso e resultado da leitura do banco pela IA. Mostra um estado por vez. */
export function LerBanco() {
  const fechar = useUiStore((estado) => estado.fecharDialogo);
  const locais = useLocais();
  const carregandoMapas = useBibliotecaStore((estado) =>
    estado.pastas.some(
      (pasta) => pasta.categoria === 'mapas' && estado.conteudo[pasta.caminho]?.estado === 'carregando',
    ),
  );
  const provedor = useBibliotecaStore((estado) => estado.ia.provedor);
  const modelo = useBibliotecaStore((estado) => (estado.ia.provedor ? estado.modeloDe(estado.ia.provedor) : null));
  const { leituras, carregado, erroAoCarregar, erros, progresso, lerLocais, parar, carregar } = useBancoStore();
  /** Locais da última leitura pedida nesta janela, para mostrar o resultado quando ela termina. */
  const [ultima, setUltima] = useState<Local[] | null>(null);

  const ler = (lista: Local[]) => {
    setUltima(lista);
    void lerLocais(lista);
  };

  const botaoFechar = <Button onClick={fechar}>Fechar</Button>;
  const janela = (acoes: ReactNode, conteudo: ReactNode) => (
    <Modal titulo="Ler o banco com IA" onFechar={fechar} acoes={acoes}>
      {conteudo}
    </Modal>
  );

  if (progresso) {
    const { feitos, total, atual, parando } = progresso;
    return janela(
      <>
        {/* Fechar não para a leitura: ela segue, e a barra de status mostra o andamento. */}
        {botaoFechar}
        <Button variante="danger" onClick={parar} disabled={parando}>
          {parando ? 'Parando depois deste local…' : 'Parar'}
        </Button>
      </>,
      <>
        <Loading texto={`${feitos} de ${total}`} progresso={total > 0 ? feitos / total : 0} />
        {atual && <p className={css.atual}>Lendo {atual}…</p>}
      </>,
    );
  }

  if (ultima) {
    const comErro = ultima.filter((local) => erros[local.id] !== undefined);
    const lidos = ultima.filter((local) => leituras[local.id] && erros[local.id] === undefined).length;
    return janela(
      <>
        {comErro.length > 0 && (
          <Button onClick={() => ler(comErro)}>Tentar de novo os que falharam</Button>
        )}
        <Button variante="primary" onClick={fechar}>
          Fechar
        </Button>
      </>,
      <>
        <p className={css.destaque}>{lidos === 1 ? '1 local lido' : `${lidos} locais lidos`}</p>
        {comErro.length > 0 && (
          <ul className={css.erros} aria-label="Locais com erro">
            {comErro.map((local) => (
              <li key={local.id}>
                <span className={css.nomeLocal}>{local.nome}:</span> {erros[local.id]}
              </li>
            ))}
          </ul>
        )}
      </>,
    );
  }

  if (!provedor || !modelo) {
    return janela(
      <>
        {botaoFechar}
        <Button
          variante="primary"
          onClick={() => {
            fechar();
            useUiStore.getState().abrirConfiguracoesIa();
          }}
        >
          Abrir Configurações de IA
        </Button>
      </>,
      <p>Conecte uma IA para ler o banco.</p>,
    );
  }

  // Sem as leituras feitas, os locais já lidos apareceriam para ler (e pagar) de novo.
  if (!carregado) return janela(botaoFechar, <Loading texto="Abrindo as leituras já feitas…" />);
  if (erroAoCarregar !== null) {
    return janela(
      botaoFechar,
      <ErrorState
        titulo="Não foi possível abrir as leituras já feitas"
        texto={erroAoCarregar}
        onTentarDeNovo={() => void carregar()}
      />,
    );
  }

  if (carregandoMapas) return janela(botaoFechar, <Loading texto="Carregando as pastas de mapas…" />);

  if (locais.length === 0) {
    return janela(
      botaoFechar,
      <EmptyState
        titulo="Nenhum mapa na biblioteca."
        acao={
          <Button
            variante="primary"
            onClick={() => {
              fechar();
              void useBibliotecaStore.getState().importarPasta('mapas');
            }}
          >
            Importar pasta de mapas
          </Button>
        }
      />,
    );
  }

  const pendentes = naoLidos(locais, leituras);
  if (pendentes.length === 0) {
    return janela(botaoFechar, <p>{locais.length === 1 ? 'O único local do banco já foi lido.' : `Os ${locais.length} locais do banco já foram lidos.`}</p>);
  }

  const imagens = pendentes.reduce((soma, local) => soma + local.variacoes.length, 0);
  const n = locaisNoPlural(pendentes.length);
  return janela(
    <>
      <Button onClick={fechar}>Cancelar</Button>
      <Button variante="primary" onClick={() => ler(pendentes)}>
        Ler {n}
      </Button>
    </>,
    <>
      <p className={css.destaque}>
        Ler {n} ({imagensNoPlural(imagens)}) com {ROTULO_PROVEDOR[provedor]} · {modelo}?
      </p>
      <p className={css.nota}>
        As variações de um local (dia, noite, sangue…) são lidas uma vez só. A imagem vai reduzida para o provedor, e
        cada local gasta da sua conta nele.
      </p>
    </>,
  );
}
