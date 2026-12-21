import { useCallback, useEffect, useState } from 'react';
import { Button } from '../components/ui/Button';
import { ErrorState, Loading } from '../components/ui/Estados';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { TEM_ASSINATURA, comModelo, conexaoDe } from '../ia/conexao';
import {
  PROVEDORES,
  ROTULO_PROVEDOR,
  apagarChave,
  chavesGuardadas,
  eErroIa,
  guardarChave,
  testarIa,
  type Conexao,
  type Provedor,
  type Situacao,
} from '../platform/ia';
import { mensagemDe, useAvisoStore } from '../store/avisoStore';
import { useBancoStore } from '../store/bancoStore';
import { useBibliotecaStore } from '../store/bibliotecaStore';
import { useUiStore } from '../store/uiStore';
import { SecaoAssinatura } from './SecaoAssinatura';
import { useSituacoes } from './useSituacoes';
import css from './ConfiguracoesIa.module.css';

const ONDE_PEGAR: Record<Provedor, string> = {
  claude: 'console.anthropic.com',
  gemini: 'aistudio.google.com',
  openai: 'platform.openai.com',
};

type Chaves = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'pronto'; lista: Provedor[] };

const ROTULO_SITUACAO: Record<Situacao, string> = {
  pronto: 'Conectado pelo seu plano',
  semLogin: 'Sem login',
  naoEncontrado: 'Não instalado',
  loginApi: 'Logado com chave de API',
  desconhecido: 'Login não confirmado',
};

const avisar = (tipo: 'sucesso' | 'erro', texto: string) => useAvisoStore.getState().avisar(tipo, texto);
const mensagemDoErro = (erro: unknown) => (eErroIa(erro) ? erro.mensagem : mensagemDe(erro));

/** Conexão (assinatura ou chave), cota e modelo de cada provedor, e o provedor que lê o banco. */
export function ConfiguracoesIa() {
  const fechar = useUiStore((estado) => estado.fecharDialogo);
  const ia = useBibliotecaStore((estado) => estado.ia);
  const definirIa = useBibliotecaStore((estado) => estado.definirIa);
  const lendo = useBancoStore((estado) => estado.progresso !== null);
  const [chaves, setChaves] = useState<Chaves>({ estado: 'carregando' });

  const buscar = useCallback(() => {
    chavesGuardadas().then(
      (lista) => setChaves({ estado: 'pronto', lista }),
      (erro: unknown) => setChaves({ estado: 'erro', mensagem: mensagemDe(erro) }),
    );
  }, []);

  useEffect(buscar, [buscar]);
  const { situacoes, conferir } = useSituacoes(TEM_ASSINATURA);

  const tentarDeNovo = () => {
    setChaves({ estado: 'carregando' });
    buscar();
  };

  const comChave = chaves.estado === 'pronto' ? chaves.lista : [];

  const aoGuardar = (provedor: Provedor) => {
    setChaves({ estado: 'pronto', lista: [...new Set([...comChave, provedor])] });
    // A primeira chave guardada já vira o provedor que lê o banco.
    if (!useBibliotecaStore.getState().ia.provedor) definirIa({ provedor });
  };

  const aoApagar = (provedor: Provedor) => {
    setChaves({ estado: 'pronto', lista: comChave.filter((p) => p !== provedor) });
    const atual = useBibliotecaStore.getState().ia;
    const modelos = { ...atual.modelos };
    delete modelos[provedor];
    definirIa({
      modelos,
      // Sem o modelo guardado, a conexão padrão seria a assinatura: a seção trocaria sozinha.
      conexoes: { ...atual.conexoes, [provedor]: 'api' },
      provedor: atual.provedor === provedor ? null : atual.provedor,
    });
  };

  /** Quem pode ler o banco agora. Enquanto o login é conferido, o provedor escolhido continua na lista. */
  const conectados = PROVEDORES.filter((provedor) => {
    if (conexaoDe(ia, provedor) === 'api') return comChave.includes(provedor);
    const situacao = situacoes[provedor];
    return situacao ? situacao === 'pronto' || situacao === 'desconhecido' : ia.provedor === provedor;
  });
  const escolhido = ia.provedor && conectados.includes(ia.provedor) ? ia.provedor : '';

  return (
    <Modal titulo="Configurações de IA" onFechar={fechar} acoes={<Button onClick={fechar}>Fechar</Button>}>
      {chaves.estado === 'carregando' && <Loading texto="Procurando as chaves guardadas…" />}
      {chaves.estado === 'erro' && (
        <ErrorState
          titulo="Não foi possível ver as chaves guardadas"
          texto={chaves.mensagem}
          onTentarDeNovo={tentarDeNovo}
        />
      )}
      {chaves.estado === 'pronto' && (
        <>
          {PROVEDORES.map((provedor) => (
            <SecaoProvedor
              key={provedor}
              provedor={provedor}
              temChave={comChave.includes(provedor)}
              situacao={situacoes[provedor]}
              onConferir={() => conferir(provedor)}
              onGuardada={() => aoGuardar(provedor)}
              onApagada={() => aoApagar(provedor)}
            />
          ))}
          <div className={css.rodape}>
            {conectados.length > 0 ? (
              <Select<Provedor | ''>
                rotulo="Ler o banco com"
                valor={escolhido}
                disabled={lendo}
                opcoes={[
                  ...(escolhido ? [] : [{ valor: '' as const, rotulo: 'Escolha' }]),
                  ...conectados.map((p) => ({ valor: p, rotulo: ROTULO_PROVEDOR[p] })),
                ]}
                onChange={(valor) => valor && definirIa({ provedor: valor })}
              />
            ) : (
              <p className={css.dica}>Conecte um provedor para ler o banco.</p>
            )}
            <p className={css.nota}>
              Os mapas lidos são enviados ao provedor escolhido. A assinatura usa a cota do seu plano, a mesma do Claude
              Code e do claude.ai, sem custo extra. O Antigravity guarda as conversas neste computador.
            </p>
            <p className={css.nota}>
              Pela chave, cada leitura gasta da sua conta no provedor. A chave fica no Gerenciador de Credenciais do
              Windows e só vai para o próprio provedor. Na chave gratuita do Gemini, o Google pode usar o que for
              enviado para melhorar os produtos dele.
            </p>
            <p className={css.nota}>
              Onde pegar a chave:{' '}
              {PROVEDORES.map((p) => `${ROTULO_PROVEDOR[p]} em ${ONDE_PEGAR[p]}`).join(', ')}.
            </p>
          </div>
        </>
      )}
    </Modal>
  );
}

type PropsChave = { provedor: Provedor; temChave: boolean; onGuardada: () => void; onApagada: () => void };
type PropsSecao = PropsChave & { situacao: Situacao | undefined; onConferir: () => Promise<Situacao> };

function SecaoProvedor({ situacao, onConferir, ...chave }: PropsSecao) {
  const { provedor, temChave } = chave;
  const nome = ROTULO_PROVEDOR[provedor];
  const conexao = useBibliotecaStore((estado) => conexaoDe(estado.ia, provedor));
  const lendo = useBancoStore((estado) => estado.progresso !== null);
  const pelaAssinatura = conexao === 'assinatura';
  const conectado = pelaAssinatura ? situacao === 'pronto' : temChave;
  const estado = pelaAssinatura ? situacao && ROTULO_SITUACAO[situacao] : temChave ? 'Chave guardada' : 'Sem chave';

  return (
    <section className={css.secao} aria-label={nome}>
      <header className={css.cabecalho}>
        <h3 className={css.nome}>{nome}</h3>
        <span className={conectado ? css.comChave : css.semChave}>{estado ?? 'Conferindo…'}</span>
      </header>
      {TEM_ASSINATURA.includes(provedor) && (
        <Select<Conexao>
          rotulo="Conectar por"
          valor={conexao}
          disabled={lendo}
          opcoes={[
            { valor: 'assinatura', rotulo: 'Assinatura (usa a cota do plano)' },
            { valor: 'api', rotulo: 'Chave de API (cobrada por uso)' },
          ]}
          onChange={(nova) => {
            const { ia, definirIa } = useBibliotecaStore.getState();
            definirIa({ conexoes: { ...ia.conexoes, [provedor]: nova } });
          }}
        />
      )}
      {pelaAssinatura ? (
        <SecaoAssinatura provedor={provedor} situacao={situacao} onConferir={onConferir} />
      ) : (
        <SecaoChave {...chave} />
      )}
    </section>
  );
}

/** Conexão pela chave de API: guardar, testar, trocar, apagar e escolher o modelo. */
function SecaoChave({ provedor, temChave, onGuardada, onApagada }: PropsChave) {
  const nome = ROTULO_PROVEDOR[provedor];
  const modeloSalvo = useBibliotecaStore((estado) => estado.modeloDe(provedor));
  const [campo, setCampo] = useState('');
  const [trocando, setTrocando] = useState(false);
  const [ocupado, setOcupado] = useState<'guardando' | 'testando' | 'apagando' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [modelos, setModelos] = useState<string[]>([]);

  const guardar = async () => {
    const chave = campo;
    // O campo esvazia na hora: a chave não fica guardada na tela.
    setCampo('');
    setOcupado('guardando');
    setErro(null);
    try {
      await guardarChave(provedor, chave);
      setTrocando(false);
      onGuardada();
      avisar('sucesso', `Chave do ${nome} guardada no cofre do Windows.`);
    } catch (falha) {
      setErro(mensagemDoErro(falha));
    } finally {
      setOcupado(null);
    }
  };

  const testar = async () => {
    setOcupado('testando');
    setErro(null);
    try {
      setModelos(await testarIa(provedor));
      avisar('sucesso', `Conexão com o ${nome} funcionando.`);
    } catch (falha) {
      setErro(mensagemDoErro(falha));
    } finally {
      setOcupado(null);
    }
  };

  const apagar = async () => {
    setOcupado('apagando');
    setErro(null);
    try {
      await apagarChave(provedor);
      setModelos([]);
      setTrocando(false);
      onApagada();
    } catch (falha) {
      setErro(mensagemDoErro(falha));
    } finally {
      setOcupado(null);
    }
  };

  const opcoesModelo = [...new Set([...(modeloSalvo ? [modeloSalvo] : []), ...modelos])];
  const mostrarCampo = !temChave || trocando;

  return (
    <>
      {mostrarCampo && (
        <form
          className={css.linha}
          onSubmit={(evento) => {
            evento.preventDefault();
            if (campo.trim()) void guardar();
          }}
        >
          <Input
            rotulo={`Chave do ${nome}`}
            rotuloOculto
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="Cole a chave aqui"
            value={campo}
            onChange={(evento) => setCampo(evento.target.value)}
          />
          <Button type="submit" variante="primary" disabled={!campo.trim() || ocupado !== null}>
            {ocupado === 'guardando' ? 'Guardando…' : 'Guardar'}
          </Button>
          {trocando && (
            <Button variante="ghost" onClick={() => setTrocando(false)}>
              Cancelar
            </Button>
          )}
        </form>
      )}

      {temChave && !trocando && (
        <div className={css.linha}>
          <Button onClick={() => void testar()} disabled={ocupado !== null}>
            {ocupado === 'testando' ? 'Testando…' : 'Testar'}
          </Button>
          <Button variante="ghost" onClick={() => setTrocando(true)} disabled={ocupado !== null}>
            Trocar chave
          </Button>
          <Button variante="danger" onClick={() => void apagar()} disabled={ocupado !== null}>
            Apagar
          </Button>
        </div>
      )}

      {erro && (
        <p className={css.erro} role="alert">
          {erro}
        </p>
      )}

      {temChave &&
        (opcoesModelo.length > 0 ? (
          <Select<string>
            rotulo="Modelo"
            valor={modeloSalvo ?? ''}
            opcoes={[
              ...(modeloSalvo ? [] : [{ valor: '', rotulo: 'Escolha um modelo' }]),
              ...opcoesModelo.map((m) => ({ valor: m, rotulo: m })),
            ]}
            onChange={(modelo) => {
              const { ia, definirIa } = useBibliotecaStore.getState();
              if (modelo) definirIa(comModelo(ia, provedor, modelo));
            }}
          />
        ) : (
          <p className={css.dica}>Clique em Testar para ver os modelos.</p>
        ))}
    </>
  );
}
