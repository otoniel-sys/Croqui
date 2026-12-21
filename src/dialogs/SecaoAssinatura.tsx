import { useEffect } from 'react';
import { Button } from '../components/ui/Button';
import { grupoDaCota } from '../ia/cota';
import { programaDe } from '../ia/programas';
import { ROTULO_PROVEDOR, type Provedor, type Situacao } from '../platform/ia';
import { useAvisoStore } from '../store/avisoStore';
import { useBibliotecaStore } from '../store/bibliotecaStore';
import { useCotaStore } from '../store/cotaStore';
import { CotaDaAssinatura } from './CotaDaAssinatura';
import { EscolhaModelo } from './EscolhaModelo';
import css from './ConfiguracoesIa.module.css';

type Props = {
  provedor: Provedor;
  /** Sem valor: ainda conferindo. */
  situacao: Situacao | undefined;
  onConferir: () => Promise<Situacao>;
};

/** Conexão pelo programa oficial, com o plano do usuário. Nada aqui gasta tokens. */
export function SecaoAssinatura({ provedor, situacao, onConferir }: Props) {
  const programa = programaDe(provedor);
  const podeLer = situacao === 'pronto' || situacao === 'desconhecido';

  const grupo = useBibliotecaStore((estado) => grupoDaCota(provedor, estado.modeloDe(provedor)));

  // De novo quando o modelo passa a gastar de outra cota (o Claude pelo Antigravity).
  useEffect(() => {
    if (podeLer) void useCotaStore.getState().atualizar(provedor);
  }, [podeLer, provedor, grupo]);

  if (!programa) return null;
  if (!situacao) return <p className={css.dica}>Conferindo o login do {programa.nome}…</p>;

  const testar = async () => {
    const [agora] = await Promise.all([onConferir(), useCotaStore.getState().atualizar(provedor)]);
    if (agora === 'pronto') {
      useAvisoStore.getState().avisar('sucesso', `${ROTULO_PROVEDOR[provedor]} conectado pelo seu plano.`);
    }
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(programa.instalar);
      useAvisoStore.getState().avisar('sucesso', 'Comando copiado.');
    } catch {
      useAvisoStore.getState().avisar('erro', 'Não foi possível copiar. Selecione o comando e copie com Ctrl+C.');
    }
  };

  if (!podeLer) {
    return (
      <>
        {situacao === 'semLogin' && (
          <p className={css.dica}>
            Abra um terminal, rode <code className={css.comando}>{programa.comando}</code> e entre com a sua conta.
          </p>
        )}
        {situacao === 'loginApi' && (
          <p className={css.dica}>
            O {programa.nome} está logado com chave de API, que é cobrada à parte. Entre com o seu plano para usar aqui.
          </p>
        )}
        {situacao === 'naoEncontrado' && (
          <>
            <p className={css.dica}>
              O {programa.nome} não foi encontrado neste computador. Para instalar, rode no PowerShell e depois entre
              com a sua conta:
            </p>
            <code className={css.comando}>{programa.instalar}</code>
          </>
        )}
        <div className={css.linha}>
          {situacao === 'naoEncontrado' && <Button onClick={() => void copiar()}>Copiar comando</Button>}
          <Button onClick={() => void onConferir()}>Conferir de novo</Button>
        </div>
      </>
    );
  }

  return (
    <>
      {situacao === 'desconhecido' && (
        <p className={css.dica}>Não deu para confirmar que o login é do seu plano. O Croqui vai perguntar antes de ler.</p>
      )}
      <CotaDaAssinatura provedor={provedor} />
      <EscolhaModelo provedor={provedor} />
      <div className={css.linha}>
        <Button onClick={() => void testar()}>Testar</Button>
      </div>
    </>
  );
}
