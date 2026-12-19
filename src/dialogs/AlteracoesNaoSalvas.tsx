import { useState } from 'react';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { salvar } from '../projeto/acoes';
import { useMapaStore } from '../store/mapaStore';
import { useUiStore } from '../store/uiStore';

/** Antes de trocar ou fechar um mapa com alterações: Salvar, Descartar ou Cancelar. */
export function AlteracoesNaoSalvas({ continuar }: { continuar: () => void }) {
  const fechar = useUiStore((estado) => estado.fecharDialogo);
  const nome = useMapaStore((estado) => estado.historico?.presente.nome ?? '');
  const [salvando, setSalvando] = useState(false);

  const seguir = () => {
    // Fecha antes de continuar: a ação pode abrir outra janela (Novo mapa).
    fechar();
    continuar();
  };

  const salvarESeguir = async () => {
    setSalvando(true);
    const salvou = await salvar();
    setSalvando(false);
    // Se não salvou (cancelou ou deu erro, já avisado), o aviso continua aberto.
    if (salvou) seguir();
  };

  return (
    <Modal
      titulo="Alterações não salvas"
      onFechar={() => !salvando && fechar()}
      acoes={
        <>
          <Button onClick={fechar} disabled={salvando}>
            Cancelar
          </Button>
          <Button variante="danger" onClick={seguir} disabled={salvando}>
            Descartar
          </Button>
          <Button variante="primary" onClick={() => void salvarESeguir()} disabled={salvando}>
            {salvando ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <p>"{nome}" tem alterações que não foram salvas. Quer salvar antes de continuar?</p>
    </Modal>
  );
}
