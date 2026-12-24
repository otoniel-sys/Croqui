import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../components/ui/Button';
import { EmptyState, ErrorState, Loading } from '../components/ui/Estados';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { Toggle } from '../components/ui/Toggle';
import { useLocais } from '../biblioteca/useLocais';
import { leituraDoLocal } from '../gerador/leitura';
import { conexaoDe, MODELO_PARA_GERAR, modeloParaGerar } from '../ia/conexao';
import { grupoDaCota, nivelDe, nomeDaCota, piorJanela, ROTULO_JANELA, textoDoAviso } from '../ia/cota';
import { infoModelo, modelosDaAssinatura } from '../ia/modelos';
import { recusaDoLogin } from '../ia/programas';
import { ROTULO_PROVEDOR, type Provedor } from '../platform/ia';
import { useBancoStore } from '../store/bancoStore';
import { useBibliotecaStore } from '../store/bibliotecaStore';
import { useCotaStore } from '../store/cotaStore';
import { useGeradorStore } from '../store/geradorStore';
import { useUiStore } from '../store/uiStore';
import { CotaDaAssinatura } from './CotaDaAssinatura';
import { Cronometro } from './Cronometro';
import { useSituacoes } from './useSituacoes';
import css from './GerarMapa.module.css';

const EXEMPLO = 'Porão de uma igreja. Um círculo ritual no centro, 3 zumbis de sangue e um cultista ferido.';

/** Modelo da assinatura para gerar, separado do que lê o banco. */
function ModeloParaGerar({ provedor }: { provedor: Provedor }) {
  const atual = useBibliotecaStore(({ ia }) => modeloParaGerar(ia, provedor)) ?? '';
  const modelos = modelosDaAssinatura(provedor);
  const escolher = (id: string) => {
    const { ia, definirIa } = useBibliotecaStore.getState();
    definirIa({ modelosGerar: { ...ia.modelosGerar, [provedor]: id } });
  };
  return (
    <Select<string>
      rotulo="Modelo"
      valor={atual}
      opcoes={[
        ...(infoModelo(provedor, atual) ? [] : [{ valor: atual, rotulo: atual }]),
        ...modelos.map((modelo) => ({
          valor: modelo.id,
          rotulo: modelo.id === MODELO_PARA_GERAR[provedor] ? `${modelo.nome} (padrão)` : modelo.nome,
        })),
      ]}
      onChange={escolher}
    />
  );
}

/** Descrição da cena, pedido à IA e andamento. Ao abrir o mapa gerado, a janela fecha. */
export function GerarMapa({ descricaoInicial }: { descricaoInicial: string }) {
  const fecharJanela = useUiStore((estado) => estado.fecharDialogo);
  const locais = useLocais();
  const carregandoMapas = useBibliotecaStore((estado) =>
    estado.pastas.some(
      (pasta) => pasta.categoria === 'mapas' && estado.conteudo[pasta.caminho]?.estado === 'carregando',
    ),
  );
  const provedor = useBibliotecaStore((estado) => estado.ia.provedor);
  const modelo = useBibliotecaStore(({ ia }) => (ia.provedor ? modeloParaGerar(ia, ia.provedor) : null));
  const pelaAssinatura = useBibliotecaStore(({ ia }) => ia.provedor !== null && conexaoDe(ia, ia.provedor) === 'assinatura');
  const cota = useCotaStore((estado) => (provedor ? estado.cotas[provedor]?.janelas : null));
  const { situacoes, conferir } = useSituacoes(provedor && pelaAssinatura ? [provedor] : []);
  const { leituras, carregado, erroAoCarregar, carregar } = useBancoStore();
  const lendoOBanco = useBancoStore((estado) => estado.progresso !== null);
  const { fase, inicio, erro, gerar, cancelar } = useGeradorStore();
  const [descricao, setDescricao] = useState(descricaoInicial);
  const [povoar, setPovoar] = useState(true);
  const [decorar, setDecorar] = useState(true);
  const temProps = useBibliotecaStore((estado) =>
    estado.pastas.some((pasta) => {
      const conteudo = estado.conteudo[pasta.caminho];
      return pasta.categoria === 'props' && conteudo?.estado === 'pronta' && conteudo.itens.length > 0;
    }),
  );

  // Um erro de antes não vale para esta janela.
  useEffect(() => useGeradorStore.setState({ erro: null }), []);
  // A cota pode ter mudado fora do Croqui. A consulta não gasta tokens.
  useEffect(() => {
    if (provedor && pelaAssinatura) void useCotaStore.getState().atualizar(provedor);
  }, [provedor, pelaAssinatura]);

  const fechar = () => {
    // Fechar no meio cancela: o mapa não pode trocar a tela depois, sem aviso.
    if (useGeradorStore.getState().fase !== 'parado') cancelar();
    fecharJanela();
  };
  const abrir = (abrirOutra: () => void) => {
    fechar();
    abrirOutra();
  };
  const abrirConfiguracoes = () => abrir(() => useUiStore.getState().abrirConfiguracoesIa());

  const situacao = provedor ? situacoes[provedor] : undefined;
  const pior = pelaAssinatura && cota ? piorJanela(cota) : null;
  const nivel = pior ? nivelDe(pior.usado) : 'normal';
  const nomeCota = provedor ? nomeDaCota(grupoDaCota(provedor, modelo)) : '';
  const lidos = locais.filter((local) => leituraDoLocal(local, leituras) !== null).length;
  const podeGerar =
    descricao.trim() !== '' && !lendoOBanco && !(pelaAssinatura && !situacao) && nivel !== 'esgotada';

  const pedir = async () => {
    if (!podeGerar) return;
    // Os botões "mesmo assim" são o OK do usuário para o login desconhecido e a cota alta.
    const aberto = await gerar(descricao, {
      povoar,
      decorar: decorar && temProps,
      aceitaLoginDesconhecido: situacao === 'desconhecido',
      aceitaCotaAlta: nivel === 'critico',
    });
    if (aberto) fecharJanela();
    // O login pode ter mudado desde que a janela abriu: confere de novo para o próximo clique usar o atual.
    else if (provedor && pelaAssinatura) void conferir(provedor);
  };

  const botaoFechar = <Button onClick={fechar}>Fechar</Button>;
  const janela = (acoes: ReactNode, conteudo: ReactNode) => (
    <Modal titulo="Gerar mapa" onFechar={fechar} acoes={acoes}>
      {conteudo}
    </Modal>
  );

  if (fase !== 'parado') {
    return janela(
      <Button onClick={fechar}>Cancelar</Button>,
      <>
        <Loading texto={fase === 'pedindo' ? 'Pedindo o plano à IA…' : 'Montando o mapa…'} />
        {fase === 'pedindo' && inicio !== null && (
          <p className={css.nota}>
            <Cronometro key={inicio} inicio={inicio} />
          </p>
        )}
      </>,
    );
  }

  if (erro !== null) {
    return janela(
      <>
        <Button onClick={() => useGeradorStore.setState({ erro: null })}>Mudar a descrição</Button>
        {botaoFechar}
      </>,
      <ErrorState titulo="Não foi possível gerar o mapa" texto={erro} onTentarDeNovo={() => void pedir()} />,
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
      <p>Conecte uma IA para gerar mapas.</p>,
    );
  }

  if (!carregado) return janela(botaoFechar, <Loading texto="Abrindo as leituras do banco…" />);
  if (erroAoCarregar !== null) {
    return janela(
      botaoFechar,
      <ErrorState
        titulo="Não foi possível abrir as leituras do banco"
        texto={erroAoCarregar}
        onTentarDeNovo={() => void carregar()}
      />,
    );
  }
  if (carregandoMapas) return janela(botaoFechar, <Loading texto="Carregando as pastas de mapas…" />);

  if (lidos === 0) {
    return janela(
      botaoFechar,
      <EmptyState
        titulo="Nenhum local lido"
        texto="A IA escolhe o lugar da cena entre os mapas do banco que ela já leu."
        acao={
          <Button variante="primary" onClick={() => abrir(() => useUiStore.getState().abrirLerBanco())}>
            Ler o banco
          </Button>
        }
      />,
    );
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

  const mesmoAssim = situacao === 'desconhecido' || nivel === 'critico';
  return janela(
    <>
      <Button onClick={fechar}>Cancelar</Button>
      <Button variante="primary" disabled={!podeGerar} onClick={() => void pedir()}>
        {mesmoAssim ? 'Gerar mesmo assim' : 'Gerar mapa'}
      </Button>
    </>,
    <>
      <label className={css.campo}>
        <span className={css.rotulo}>Descreva a cena</span>
        <textarea
          className={css.cena}
          value={descricao}
          placeholder={EXEMPLO}
          // A janela abre para escrever: o foco já vai para a descrição.
          autoFocus
          rows={4}
          onChange={(evento) => setDescricao(evento.target.value)}
          onKeyDown={(evento) => {
            if (evento.key === 'Enter' && evento.ctrlKey) {
              evento.preventDefault();
              void pedir();
            }
          }}
        />
        <span className={css.dica}>Ctrl+Enter gera.</span>
      </label>
      <Toggle rotulo="Povoar com tokens" ligado={povoar} onChange={setPovoar} />
      <Toggle rotulo="Decorar com props" ligado={decorar && temProps} desativado={!temProps} onChange={setDecorar} />
      {!temProps && <p className={css.nota}>Importe uma pasta de props na biblioteca para decorar.</p>}
      <p className={css.nota}>
        A IA escolhe entre {lidos === 1 ? 'o único local lido' : `os ${lidos} locais lidos`} do banco, com{' '}
        {ROTULO_PROVEDOR[provedor]}.
      </p>
      {pelaAssinatura ? (
        <>
          <ModeloParaGerar provedor={provedor} />
          <CotaDaAssinatura provedor={provedor} soSessao />
        </>
      ) : (
        <p className={css.nota}>Usa {modelo} pela chave de API; cada pedido gasta da sua conta.</p>
      )}
      {lendoOBanco && <p className={css.alerta}>Espere a leitura do banco terminar.</p>}
      {pior && nivel === 'esgotada' && (
        <p className={css.alerta}>{textoDoAviso(nomeCota, pior, new Date())} Até lá, não dá para gerar.</p>
      )}
      {pior && nivel === 'critico' && (
        <p className={css.alerta}>
          A {ROTULO_JANELA[pior.janela]} do {nomeCota} já está em {Math.floor(pior.usado)}%.
        </p>
      )}
      {situacao === 'desconhecido' && (
        <p className={css.alerta}>
          Não deu para confirmar que o login é do seu plano. Se for uma conta de API, o pedido é cobrado.
        </p>
      )}
      <p className={css.nota}>Uma chamada de texto, sem imagem.</p>
    </>,
  );
}
