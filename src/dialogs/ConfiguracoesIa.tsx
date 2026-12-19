import { useCallback, useEffect, useState } from 'react';
import { Button } from '../components/ui/Button';
import { ErrorState, Loading } from '../components/ui/Estados';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import {
  PROVEDORES,
  ROTULO_PROVEDOR,
  apagarChave,
  chavesGuardadas,
  eErroIa,
  guardarChave,
  testarIa,
  type Provedor,
} from '../platform/ia';
import { mensagemDe, useAvisoStore } from '../store/avisoStore';
import { useBibliotecaStore } from '../store/bibliotecaStore';
import { useUiStore } from '../store/uiStore';
import css from './ConfiguracoesIa.module.css';

const ONDE_PEGAR: Record<Provedor, string> = {
  claude: 'console.anthropic.com',
  gemini: 'aistudio.google.com',
  openai: 'platform.openai.com',
};

type Chaves = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'pronto'; lista: Provedor[] };

const avisar = (tipo: 'sucesso' | 'erro', texto: string) => useAvisoStore.getState().avisar(tipo, texto);
const mensagemDoErro = (erro: unknown) => (eErroIa(erro) ? erro.mensagem : mensagemDe(erro));

/** Chaves, modelo de cada provedor e provedor que lê o banco. */
export function ConfiguracoesIa() {
  const fechar = useUiStore((estado) => estado.fecharDialogo);
  const ia = useBibliotecaStore((estado) => estado.ia);
  const definirIa = useBibliotecaStore((estado) => estado.definirIa);
  const [chaves, setChaves] = useState<Chaves>({ estado: 'carregando' });

  const buscar = useCallback(() => {
    chavesGuardadas().then(
      (lista) => setChaves({ estado: 'pronto', lista }),
      (erro: unknown) => setChaves({ estado: 'erro', mensagem: mensagemDe(erro) }),
    );
  }, []);

  useEffect(buscar, [buscar]);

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
    definirIa({ modelos, provedor: atual.provedor === provedor ? null : atual.provedor });
  };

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
              onGuardada={() => aoGuardar(provedor)}
              onApagada={() => aoApagar(provedor)}
            />
          ))}
          <div className={css.rodape}>
            {comChave.length > 0 ? (
              <Select<Provedor | ''>
                rotulo="Ler o banco com"
                valor={ia.provedor && comChave.includes(ia.provedor) ? ia.provedor : ''}
                opcoes={[
                  ...(ia.provedor && comChave.includes(ia.provedor) ? [] : [{ valor: '' as const, rotulo: 'Escolha' }]),
                  ...comChave.map((p) => ({ valor: p, rotulo: ROTULO_PROVEDOR[p] })),
                ]}
                onChange={(valor) => valor && definirIa({ provedor: valor })}
              />
            ) : (
              <p className={css.dica}>Guarde a chave de um provedor para ler o banco.</p>
            )}
            <p className={css.nota}>
              A chave fica no Gerenciador de Credenciais do Windows e não sai do Croqui, a não ser para o próprio
              provedor. Os mapas lidos são enviados ao provedor escolhido, e cada leitura gasta da sua conta nele.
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

type PropsSecao = { provedor: Provedor; temChave: boolean; onGuardada: () => void; onApagada: () => void };

function SecaoProvedor({ provedor, temChave, onGuardada, onApagada }: PropsSecao) {
  const nome = ROTULO_PROVEDOR[provedor];
  const modeloSalvo = useBibliotecaStore((estado) => estado.modeloDe(provedor));
  const ia = useBibliotecaStore((estado) => estado.ia);
  const definirIa = useBibliotecaStore((estado) => estado.definirIa);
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
    <section className={css.secao} aria-label={nome}>
      <header className={css.cabecalho}>
        <h3 className={css.nome}>{nome}</h3>
        <span className={temChave ? css.comChave : css.semChave}>{temChave ? 'Chave guardada' : 'Sem chave'}</span>
      </header>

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
            onChange={(modelo) => modelo && definirIa({ modelos: { ...ia.modelos, [provedor]: modelo } })}
          />
        ) : (
          <p className={css.dica}>Clique em Testar para ver os modelos.</p>
        ))}
    </section>
  );
}
