import { EmptyState } from '../components/ui/Estados';
import { Panel } from '../components/ui/Panel';

export function Camadas() {
  return (
    <Panel titulo="Camadas">
      <EmptyState titulo="Sem camadas" texto="Abra ou crie um mapa para ver as camadas dele." />
    </Panel>
  );
}
