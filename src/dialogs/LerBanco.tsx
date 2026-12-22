import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../components/ui/Button';
import { EmptyState, ErrorState, Loading } from '../components/ui/Estados';
import { Modal } from '../components/ui/Modal';
import { NumberInput } from '../components/ui/NumberInput';
import type { Local } from '../biblioteca/locais';
import { useLocais } from '../biblioteca/useLocais';
import { gradeDoLocal } from '../gerador/leitura';
import { conexaoDe } from '../ia/conexao';
import { grupoDaCota, nivelDe, nomeDaCota, piorJanela, ROTULO_JANELA, textoDoAviso } from '../ia/cota';
import { recusaDoLogin } from '../ia/programas';
import { ROTULO_PROVEDOR } from '../platform/ia';
import { naoLidos, useBancoStore } from '../store/bancoStore';
import { useBibliotecaStore } from '../store/bibliotecaStore';
import { useCotaStore } from '../store/cotaStore';
import { useUiStore } from '../store/uiStore';
import { CotaDaAssinatura } from './CotaDaAssinatura';
import { EscolhaModelo } from './EscolhaModelo';
import { useSituacoes } from './useSituacoes';
import css from './LerBanco.module.css';

const locaisNoPlural = (n: number) => (n === 1 ? '1 local' : `${n} locais`);
const imagensNoPlural = (n: number) => (n === 1 ? '1 imagem' : `${n} imagens`);

/** Segundos desde que o local atual começou: alguns modelos levam minutos, e a barra só anda no fim. */
function Cronometro({ inicio }: { inicio: number }) {
  const [agora, setAgora] = useState(inicio);
  useEffect(() => {
    const relogio = window.setInterval(() => setAgora(Date.now()), 1000);
    return () => window.clearInterval(relogio);
  }, []);
  const segundos = Math.max(0, Math.floor((agora - inicio) / 1000));
  const minutos = Math.floor(segundos / 60);
  return <>{minutos > 0 ? `${minutos} min ${segundos % 60} s` : `${segundos} s`}</>;
}

/** Confirmação, progresso e resultado da leitura do banco pela IA. Mostra um estado por vez. */
export function LerBanco() {
  const fecharJanela = useUiStore((estado) => estado.fecharDialogo);
  const locais = useLocais();
  const carregandoMapas = useBibliotecaStore((estado) =>
    estado.pastas.some(
      (pasta) => pasta.categoria === 'mapas' && estado.conteudo[pasta.caminho]?.estado === 'carregando',
    ),
  );
  const provedor = useBibliotecaStore((estado) => estado.ia.provedor);
  const modelo = useBibliotecaStore((estado) => (estado.ia.provedor ? estado.modeloDe(estado.ia.provedor) : null));
  const pelaAssinatura = useBibliotecaStore(({ ia }) => ia.provedor !== null && conexaoDe(ia, ia.provedor) === 'assinatura');
  const cota = useCotaStore((estado) => (provedor ? estado.cotas[provedor]?.janelas : null));
  const { situacoes } = useSituacoes(provedor && pelaAssinatura ? [provedor] : []);
  const {
    leituras,
    carregado,
    erroAoCarregar,
    erros,
    progresso,
    ultimoGasto,
    motivoDaParada,
    ultimaLeitura,
    esquecerResultado,
    lerLocais,
    continuar,
    parar,
    carregar,
  } = useBancoStore();
  /** `null`: todos os que faltam. */
  const [quantidade, setQuantidade] = useState<number | null>(null);
  const fechar = () => {
    // Fechar no meio da leitura guarda o resultado para quando a janela voltar.
    if (!progresso) esquecerResultado();
    fecharJanela();
  };

  // Os números da cota podem ter mudado no Claude Code ou no claude.ai. A consulta não gasta tokens.
  useEffect(() => {
    if (provedor && pelaAssinatura) void useCotaStore.getState().atualizar(provedor);
  }, [provedor, pelaAssinatura]);

  const situacao = provedor ? situacoes[provedor] : undefined;
  const nomeCota = provedor ? nomeDaCota(grupoDaCota(provedor, modelo)) : '';
  const abrirConfiguracoes = () => {
    fechar();
    useUiStore.getState().abrirConfiguracoesIa();
  };

  const ler = (lista: Local[], avisadoDaCota: boolean) => {
    // Com o login desconhecido, o botão é "Ler mesmo assim": clicar nele é o OK.
    void lerLocais(lista, { aceitaLoginDesconhecido: situacao === 'desconhecido', avisadoDaCota });
  };

  const botaoFechar = <Button onClick={fechar}>Fechar</Button>;
  const janela = (acoes: ReactNode, conteudo: ReactNode) => (
    <Modal titulo="Ler o banco com IA" onFechar={fechar} acoes={acoes}>
      {conteudo}
    </Modal>
  );

  if (progresso) {
    const { feitos, total, atual, inicioDoAtual, pausa, parando } = progresso;
    if (pausa !== null) {
      return janela(
        <>
          <Button onClick={parar}>Parar por aqui</Button>
          <Button variante="primary" onClick={continuar}>
            Continuar mesmo assim
          </Button>
        </>,
        <>
          <p className={css.destaque}>Leitura pausada</p>
          <p>{pausa}</p>
          {provedor && <CotaDaAssinatura provedor={provedor} />}
          <p className={css.nota}>
            {feitos} de {total} feitos, e o que foi lido já está salvo. Se parar, é só ler o resto depois.
          </p>
        </>,
      );
    }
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
        {!atual && !parando && <p className={css.atual}>Conferindo o login e a cota…</p>}
        {atual && (
          <p className={css.atual}>
            Lendo {atual}… {inicioDoAtual !== null && <Cronometro key={inicioDoAtual} inicio={inicioDoAtual} />}
          </p>
        )}
        {provedor && pelaAssinatura && <CotaDaAssinatura provedor={provedor} soSessao />}
      </>,
    );
  }

  const pendentes = naoLidos(locais, leituras);

  if (ultimaLeitura) {
    const comErro = ultimaLeitura.filter((local) => erros[local.id] !== undefined);
    const lidos = ultimaLeitura.filter((local) => leituras[local.id] && erros[local.id] === undefined).length;
    return janela(
      <>
        {comErro.length > 0 && (
          <Button onClick={() => ler(comErro, false)}>Tentar de novo os que falharam</Button>
        )}
        {pendentes.length > comErro.length && <Button onClick={esquecerResultado}>Ler os que faltam</Button>}
        <Button variante="primary" onClick={fechar}>
          Fechar
        </Button>
      </>,
      <>
        <p className={css.destaque}>
          {lidos === 0 ? 'Nenhum local foi lido.' : lidos === 1 ? '1 local lido.' : `${lidos} locais lidos.`}
          {ultimoGasto !== null &&
            ` Usou ${ultimoGasto < 1 ? 'menos de 1%' : `${Math.round(ultimoGasto)}%`} da sessão do ${nomeCota}.`}
        </p>
        {motivoDaParada && <p>{motivoDaParada}</p>}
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
        <Button variante="primary" onClick={abrirConfiguracoes}>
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

  if (pendentes.length === 0) {
    return janela(botaoFechar, <p>{locais.length === 1 ? 'O único local do banco já foi lido.' : `Os ${locais.length} locais do banco já foram lidos.`}</p>);
  }

  const recusa = pelaAssinatura && situacao ? recusaDoLogin(provedor, situacao, true) : null;
  if (recusa) {
    return janela(
      <>
        {botaoFechar}
        <Button variante="primary" onClick={abrirConfiguracoes}>
          Abrir Configurações de IA
        </Button>
      </>,
      <p>{recusa}</p>,
    );
  }

  const escolhidos = pendentes.slice(0, quantidade ?? pendentes.length);
  const conferir = pendentes.flatMap((local) => {
    const recusado = gradeDoLocal(local).nomeRecusado;
    return recusado ? [{ local, recusado }] : [];
  });
  const imagens = escolhidos.reduce((soma, local) => soma + local.variacoes.length, 0);
  const pior = pelaAssinatura && cota ? piorJanela(cota) : null;
  const nivel = pior ? nivelDe(pior.usado) : 'normal';
  return janela(
    <>
      <Button onClick={fechar}>Cancelar</Button>
      <Button variante="primary" disabled={(pelaAssinatura && !situacao) || nivel === 'esgotada'} onClick={() => ler(escolhidos, nivel === 'critico')}>
        {situacao === 'desconhecido' ? 'Ler mesmo assim' : `Ler ${locaisNoPlural(escolhidos.length)}`}
      </Button>
    </>,
    <>
      <p className={css.destaque}>
        {pendentes.length === 1 ? 'Falta 1 local' : `Faltam ${pendentes.length} locais`} para ler com{' '}
        {ROTULO_PROVEDOR[provedor]}
        {!pelaAssinatura && `, modelo ${modelo}`}
      </p>
      {pendentes.length > 1 && (
        <NumberInput
          rotulo={`Quantos ler agora (de ${pendentes.length})`}
          valor={escolhidos.length}
          min={1}
          max={pendentes.length}
          inteiro
          onChange={setQuantidade}
        />
      )}
      {conferir.length > 0 && (
        <section className={css.conferir} aria-label="Confira o tamanho">
          <p className={css.destaque}>Confira o tamanho</p>
          <ul>
            {conferir.map(({ local, recusado }) => (
              <li key={local.id}>
                <span className={css.nomeLocal}>{local.nome}:</span> o nome diz {recusado.colunas}x{recusado.linhas},
                mas a imagem não tem essa proporção. Ponha o tamanho certo no nome da pasta antes de ler.
              </li>
            ))}
          </ul>
        </section>
      )}
      {pelaAssinatura && (
        <>
          <EscolhaModelo provedor={provedor} />
          <CotaDaAssinatura provedor={provedor} />
        </>
      )}
      {pior && nivel === 'esgotada' && (
        <p className={css.alerta}>{textoDoAviso(nomeCota, pior, new Date())} Até lá, não dá para ler.</p>
      )}
      {pior && nivel === 'critico' && (
        <p className={css.alerta}>
          A {ROTULO_JANELA[pior.janela]} do {nomeCota} já está em {Math.floor(pior.usado)}%. A leitura pode parar no
          meio.
        </p>
      )}
      {situacao === 'desconhecido' && (
        <p className={css.alerta}>
          Não deu para confirmar que o login é do seu plano. Se for uma conta de API, a leitura é cobrada.
        </p>
      )}
      <p className={css.nota}>
        {imagensNoPlural(imagens)}: as variações de um local (dia, noite, sangue…) são lidas uma vez só.{' '}
        {pelaAssinatura
          ? 'Usa a cota da sua assinatura, sem custo extra. Se ela acabar no meio, os locais lidos ficam salvos e você continua depois.'
          : 'A imagem vai reduzida para o provedor, e cada local gasta da sua conta nele.'}
      </p>
    </>,
  );
}
