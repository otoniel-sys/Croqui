import { Medidor } from '../components/ui/Medidor';
import { nivelDe, quandoRenova } from '../ia/cota';
import type { JanelaCota, Provedor } from '../platform/ia';
import { useCotaStore } from '../store/cotaStore';
import css from './CotaDaAssinatura.module.css';

const ROTULO: Record<JanelaCota['janela'], string> = { sessao: 'Sessão de 5 horas', semana: 'Semana' };

type Props = { provedor: Provedor; soSessao?: boolean };

/** Quanto do plano já foi usado. Sem resposta do programa, diz que não sabe, e nunca mostra 0%. */
export function CotaDaAssinatura({ provedor, soSessao = false }: Props) {
  const cota = useCotaStore((estado) => estado.cotas[provedor]);
  const janelas = cota?.janelas?.filter(({ janela }) => !soSessao || janela === 'sessao') ?? [];
  if (janelas.length === 0) {
    const texto = !cota || cota.buscando ? 'Consultando a cota…' : 'Cota indisponível. Ler o banco continua funcionando.';
    return <p className={css.semCota}>{texto}</p>;
  }
  const agora = new Date();
  return (
    <div className={css.janelas}>
      {janelas.map(({ janela, usado, renova }) => {
        const quando = quandoRenova(renova, agora);
        return (
          <Medidor
            key={janela}
            rotulo={ROTULO[janela]}
            valor={usado}
            nivel={nivelDe(usado)}
            detalhe={quando && `renova ${quando}`}
          />
        );
      })}
    </div>
  );
}
