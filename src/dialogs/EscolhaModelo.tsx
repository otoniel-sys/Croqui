import { useState } from 'react';
import { Button } from '../components/ui/Button';
import { Select } from '../components/ui/Select';
import { comModelo } from '../ia/conexao';
import { infoModelo, modelosDaAssinatura, type InfoModelo } from '../ia/modelos';
import type { Provedor } from '../platform/ia';
import { useBancoStore } from '../store/bancoStore';
import { useBibliotecaStore } from '../store/bibliotecaStore';
import css from './EscolhaModelo.module.css';

/** Modelo da assinatura, com o que muda de um para o outro. */
export function EscolhaModelo({ provedor }: { provedor: Provedor }) {
  const atual = useBibliotecaStore((estado) => estado.modeloDe(provedor)) ?? '';
  // Trocar no meio da leitura mudaria a cota vigiada, mas não o modelo que está lendo.
  const lendo = useBancoStore((estado) => estado.progresso !== null);
  const [comparando, setComparando] = useState(false);
  const modelos = modelosDaAssinatura(provedor);
  const info = infoModelo(provedor, atual);

  const escolher = (id: string) => {
    const { ia, definirIa } = useBibliotecaStore.getState();
    definirIa(comModelo(ia, provedor, id));
  };

  return (
    <div className={css.escolha}>
      <div className={css.linha}>
        <Select<string>
          rotulo="Modelo"
          valor={atual}
          disabled={lendo}
          opcoes={[
            ...(info ? [] : [{ valor: atual, rotulo: atual }]),
            ...modelos.map((modelo, i) => ({
              valor: modelo.id,
              rotulo: i === 0 ? `${modelo.nome} (padrão)` : modelo.nome,
            })),
          ]}
          onChange={escolher}
        />
        <Button tamanho="sm" variante="ghost" aria-expanded={comparando} onClick={() => setComparando(!comparando)}>
          {comparando ? 'Fechar comparação' : 'Comparar modelos'}
        </Button>
      </div>
      {comparando ? (
        <ul className={css.lista} aria-label="Modelos">
          {modelos.map((modelo) => (
            <li key={modelo.id}>
              <button
                type="button"
                className={css.opcao}
                aria-pressed={modelo.id === atual}
                disabled={lendo}
                onClick={() => escolher(modelo.id)}
              >
                <span className={css.nome}>{modelo.nome}</span>
                <Ficha info={modelo} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        info && <Ficha info={info} />
      )}
    </div>
  );
}

function Ficha({ info }: { info: InfoModelo }) {
  return (
    <span className={css.ficha}>
      <span>{info.paraQue}.</span>
      <span className={css.vantagem}>{info.vantagem}.</span>
      <span className={css.desvantagem}>{info.desvantagem}.</span>
      <span className={css.numeros}>
        {info.tempo} por local, gasto {info.gasto}
      </span>
    </span>
  );
}
