import { useEffect } from 'react';
import { aoPedirFechar, definirTituloJanela, fecharJanelaDeVez } from '../platform/projeto';
import { temAlteracoes, useMapaStore, useTemAlteracoes } from '../store/mapaStore';
import { protegerAlteracoes } from './acoes';
import { tituloDaJanela } from './arquivo';

/** Título da janela com o nome do mapa, e aviso de alterações não salvas ao fechar pelo X. */
export function useJanelaDoMapa() {
  const nome = useMapaStore((estado) => estado.historico?.presente.nome ?? null);
  const pendente = useTemAlteracoes();

  useEffect(() => {
    definirTituloJanela(tituloDaJanela(nome, pendente)).catch((erro: unknown) =>
      console.error('Não foi possível mudar o título da janela', erro),
    );
  }, [nome, pendente]);

  useEffect(() => {
    let ativo = true;
    let desligar: (() => void) | null = null;
    aoPedirFechar(() => {
      if (!temAlteracoes(useMapaStore.getState())) return true;
      protegerAlteracoes(() => {
        fecharJanelaDeVez().catch((erro: unknown) => console.error('Não foi possível fechar a janela', erro));
      });
      return false;
    })
      .then((funcao) => {
        if (ativo) desligar = funcao;
        else funcao();
      })
      .catch((erro: unknown) => console.error('Não foi possível vigiar o fechamento da janela', erro));
    return () => {
      ativo = false;
      desligar?.();
    };
  }, []);
}
