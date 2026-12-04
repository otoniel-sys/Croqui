import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/Estados';
import { Panel } from '../components/ui/Panel';

export function Biblioteca() {
  return (
    <Panel titulo="Biblioteca">
      <EmptyState
        titulo="Nenhuma imagem"
        texto="Importe uma pasta do seu PC com props ou tokens."
        acao={<Button disabled>Importar pasta</Button>}
      />
    </Panel>
  );
}
