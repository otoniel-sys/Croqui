/**
 * Fila que roda no máximo `limite` tarefas ao mesmo tempo. Serve para pedir miniaturas sem
 * mandar 300 imagens para o disco de uma vez.
 */
export function criarFila(limite: number) {
  let ativas = 0;
  const esperando: (() => void)[] = [];

  const proxima = () => {
    if (ativas >= limite) return;
    const iniciar = esperando.shift();
    if (iniciar) iniciar();
  };

  return function enfileirar<T>(tarefa: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolver, rejeitar) => {
      esperando.push(() => {
        ativas++;
        tarefa()
          .then(resolver, rejeitar)
          .finally(() => {
            ativas--;
            proxima();
          });
      });
      proxima();
    });
  };
}
