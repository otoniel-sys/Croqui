import { useEffect, useState } from 'react';
import { situacaoAssinatura, type Provedor, type Situacao } from '../platform/ia';

type Situacoes = Partial<Record<Provedor, Situacao>>;

const perguntar = (provedor: Provedor) => situacaoAssinatura(provedor).catch((): Situacao => 'desconhecido');

/** Login dos programas oficiais, conferido ao montar. Sem valor: ainda conferindo. Não gasta tokens. */
export function useSituacoes(provedores: readonly Provedor[]) {
  const [situacoes, setSituacoes] = useState<Situacoes>({});
  const guardar = (provedor: Provedor, situacao: Situacao | undefined) =>
    setSituacoes((atuais) => ({ ...atuais, [provedor]: situacao }));

  const lista = provedores.join(',');
  useEffect(() => {
    for (const provedor of lista.split(',').filter(Boolean) as Provedor[]) {
      void perguntar(provedor).then((situacao) => guardar(provedor, situacao));
    }
  }, [lista]);

  const conferir = async (provedor: Provedor): Promise<Situacao> => {
    guardar(provedor, undefined);
    const situacao = await perguntar(provedor);
    guardar(provedor, situacao);
    return situacao;
  };

  return { situacoes, conferir };
}
