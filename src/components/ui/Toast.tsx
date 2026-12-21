import { useEffect } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { useAvisoStore, type Aviso } from '../../store/avisoStore';
import { IconButton } from './IconButton';
import css from './ui.module.css';

const DURACAO_MS = 4000;
/** Avisos de cota têm mais texto para ler. */
const DURACAO_AVISO_MS = 8000;

const VISUAL: Record<Aviso['tipo'], { Icone: LucideIcon; classe: string | undefined }> = {
  sucesso: { Icone: CircleCheck, classe: css.iconeSucesso },
  info: { Icone: Info, classe: css.iconeInfo },
  aviso: { Icone: TriangleAlert, classe: css.iconeAviso },
  erro: { Icone: CircleAlert, classe: css.iconeErro },
};

function ItemAviso({ aviso }: { aviso: Aviso }) {
  const fechar = useAvisoStore((estado) => estado.fechar);
  const erro = aviso.tipo === 'erro';
  const { Icone, classe } = VISUAL[aviso.tipo];
  const duracao = aviso.tipo === 'sucesso' ? DURACAO_MS : DURACAO_AVISO_MS;

  useEffect(() => {
    // Erros ficam na tela até o usuário fechar.
    if (erro) return;
    const timer = window.setTimeout(() => fechar(aviso.id), duracao);
    return () => window.clearTimeout(timer);
  }, [aviso.id, erro, duracao, fechar]);

  return (
    <div role={erro ? 'alert' : 'status'} className={css.toast}>
      <Icone size={16} aria-hidden className={classe} />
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
