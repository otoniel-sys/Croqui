import { describe, expect, it } from 'vitest';
import { criarFila } from './fila';

/** Promessa que o teste resolve ou rejeita quando quiser. */
function controlada<T>() {
  let resolver!: (valor: T) => void;
  let rejeitar!: (erro: Error) => void;
  const promessa = new Promise<T>((ok, falha) => {
    resolver = ok;
    rejeitar = falha;
  });
  return { promessa, resolver, rejeitar };
}

const esvaziar = () => new Promise((pronto) => setTimeout(pronto, 0));

describe('criarFila', () => {
  it('roda no máximo N tarefas ao mesmo tempo e todas terminam', async () => {
    const enfileirar = criarFila(3);
    const controles = Array.from({ length: 10 }, () => controlada<number>());
    let ativas = 0;
    let maximo = 0;

    const resultados = controles.map((controle, i) =>
      enfileirar(async () => {
        ativas++;
        maximo = Math.max(maximo, ativas);
        const valor = await controle.promessa;
        ativas--;
        return valor * 10 + i;
      }),
    );

    for (const [i, controle] of controles.entries()) {
      await esvaziar();
      expect(ativas).toBeLessThanOrEqual(3);
      controle.resolver(i);
    }

    expect(await Promise.all(resultados)).toEqual(controles.map((_, i) => i * 11));
    expect(maximo).toBe(3);
  });

  it('uma tarefa que falha não trava a fila', async () => {
    const enfileirar = criarFila(1);
    const falha = enfileirar(() => Promise.reject(new Error('quebrou')));
    const depois = enfileirar(() => Promise.resolve('ok'));

    await expect(falha).rejects.toThrow('quebrou');
    await expect(depois).resolves.toBe('ok');
  });
});
