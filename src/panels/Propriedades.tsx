import { EmptyState } from '../components/ui/Estados';
import { Panel } from '../components/ui/Panel';

export function Propriedades() {
  return (
    <Panel titulo="Propriedades">
      <EmptyState titulo="Nada selecionado" texto="Clique em um objeto do mapa para editá-lo." />
    </Panel>
  );
}
