import { Toasts } from './components/ui/Toast';
import { CanvasVazio } from './editor/CanvasVazio';
import { useAtalhos } from './editor/useAtalhos';
import { BarraStatus } from './panels/BarraStatus';
import { BarraSuperior } from './panels/BarraSuperior';
import { Biblioteca } from './panels/Biblioteca';
import { Camadas } from './panels/Camadas';
import { PainelLateral } from './panels/PainelLateral';
import { Propriedades } from './panels/Propriedades';
import css from './App.module.css';

export function App() {
  useAtalhos();

  return (
    <div className={css.app}>
      <BarraSuperior />
      <div className={css.meio}>
        <PainelLateral lado="esquerdo">
          <Biblioteca />
        </PainelLateral>
        <main className={css.centro}>
          <CanvasVazio />
        </main>
        <PainelLateral lado="direito">
          <Camadas />
          <Propriedades />
        </PainelLateral>
      </div>
      <BarraStatus />
      <Toasts />
    </div>
  );
}
