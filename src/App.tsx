import { useEffect } from 'react';
import { Toasts } from './components/ui/Toast';
import { AlteracoesNaoSalvas } from './dialogs/AlteracoesNaoSalvas';
import { ConfiguracoesIa } from './dialogs/ConfiguracoesIa';
import { LerBanco } from './dialogs/LerBanco';
import { NovoMapa } from './dialogs/NovoMapa';
import { Canvas } from './editor/Canvas';
import { CanvasVazio } from './editor/CanvasVazio';
import { useAtalhos } from './editor/useAtalhos';
import { BarraStatus } from './panels/BarraStatus';
import { BarraSuperior } from './panels/BarraSuperior';
import { Biblioteca } from './panels/Biblioteca';
import { Camadas } from './panels/Camadas';
import { PainelLateral } from './panels/PainelLateral';
import { Propriedades } from './panels/Propriedades';
import { useJanelaDoMapa } from './projeto/useJanelaDoMapa';
import { useBancoStore } from './store/bancoStore';
import { useBibliotecaStore } from './store/bibliotecaStore';
import { useMapa, useMapaStore } from './store/mapaStore';
import { useUiStore } from './store/uiStore';
import css from './App.module.css';

export function App() {
  useAtalhos();
  useJanelaDoMapa();
  useEffect(() => {
    void useBibliotecaStore.getState().iniciar();
    void useBancoStore.getState().carregar();
  }, []);
  const mapa = useMapa();
  const aberturas = useMapaStore((estado) => estado.aberturas);
  const dialogo = useUiStore((estado) => estado.dialogo);

  return (
    <div className={css.app}>
      <BarraSuperior />
      <div className={css.meio}>
        <PainelLateral lado="esquerdo">
          <Biblioteca />
        </PainelLateral>
        <main className={css.centro}>
          {/* A chave recria o canvas a cada mapa aberto, para enquadrar o mapa novo. */}
          {mapa ? <Canvas key={aberturas} mapa={mapa} /> : <CanvasVazio />}
        </main>
        <PainelLateral lado="direito">
          <Camadas />
          <Propriedades />
        </PainelLateral>
      </div>
      <BarraStatus />
      <Toasts />
      {dialogo?.tipo === 'novoMapa' && <NovoMapa key={dialogo.imagem ?? ''} imagemInicial={dialogo.imagem} />}
      {dialogo?.tipo === 'alteracoesNaoSalvas' && <AlteracoesNaoSalvas continuar={dialogo.continuar} />}
      {dialogo?.tipo === 'configuracoesIa' && <ConfiguracoesIa />}
      {dialogo?.tipo === 'lerBanco' && <LerBanco />}
    </div>
  );
}
