import { useEffect } from 'react';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useAvisoStore, type Aviso } from '../../store/avisoStore';
import { IconButton } from './IconButton';
import css from './ui.module.css';

const DURACAO_MS = 4000;

function ItemAviso({ aviso }: { aviso: Aviso }) {
  const fechar = useAvisoStore((estado) => estado.fechar);
  const erro = aviso.tipo === 'erro';
  const Icone = erro ? CircleAlert : CircleCheck;

  useEffect(() => {
    // Erros ficam na tela até o usuário fechar.
    if (erro) return;
    const timer = window.setTimeout(() => fechar(aviso.id), DURACAO_MS);
    return () => window.clearTimeout(timer);
  }, [aviso.id, erro, fechar]);

  return (
    <div role={erro ? 'alert' : 'status'} className={css.toast}>
      <Icone size={16} aria-hidden className={erro ? css.iconeErro : css.iconeSucesso} />
      <span className={css.toastTexto}>{aviso.texto}</span>
      <IconButton icone={X} rotulo="Fechar aviso" onClick={() => fechar(aviso.id)} />
    </div>
  );
}

export function Toasts() {
  const avisos = useAvisoStore((estado) => estado.avisos);
  return (
    <div className={css.toasts}>
      {avisos.map((aviso) => (
        <ItemAviso key={aviso.id} aviso={aviso} />
      ))}
    </div>
  );
}
