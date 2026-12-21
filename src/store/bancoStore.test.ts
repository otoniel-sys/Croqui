import { beforeEach, describe, expect, it, vi } from 'vitest';
import { criarItens, type ItemBiblioteca } from '../biblioteca/itens';
import { agruparLocais, type Local } from '../biblioteca/locais';

const ia = vi.hoisted(() => ({ pedirIa: vi.fn() }));
vi.mock('../platform/ia', async (original) => ({ ...(await original<typeof import('../platform/ia')>()), ...ia }));

const banco = vi.hoisted(() => ({ lerBanco: vi.fn(), salvarLeitura: vi.fn(), esquecerLeitura: vi.fn() }));
vi.mock('../platform/banco', () => banco);

const B = 'C:/Croqui/mapas/battlemaps';

function item(caminho: string): ItemBiblioteca {
  const [criado] = criarItens({ caminho: B, categoria: 'mapas' }, [{ caminho, larguraPx: 560, alturaPx: 420 }]);
  if (!criado) throw new Error('item não criado');
  return criado;
}

/** Três locais de 4 × 3, um por pasta. */
function locais(): Local[] {
  return agruparLocais([item(`${B}/Alfa 4x3/a.jpg`), item(`${B}/Beta 4x3/b.jpg`), item(`${B}/Gama 4x3/c.jpg`)]);
}

const comTexto = (texto: string) => ({ texto, cota: null });
const RESPOSTA = comTexto(
  JSON.stringify({
    descricao: 'Um lugar.',
    etiquetas: ['interior'],
    comodos: [],
    ocupacao: ['....', '....', '....'],
    passagens: [],
  }),
);

/** Stores novos, com o banco já carregado (vazio) e o Claude escolhido. */
async function novosStores({ carregado = true } = {}) {
  vi.resetModules();
  const { useBancoStore, naoLidos } = await import('./bancoStore');
  const { useBibliotecaStore } = await import('./bibliotecaStore');
  const { useAvisoStore } = await import('./avisoStore');
  useBibliotecaStore.setState({ ia: { provedor: 'claude', modelos: {}, conexoes: { claude: 'api' } } });
  if (carregado) await useBancoStore.getState().carregar();
  return { useBancoStore, naoLidos, useBibliotecaStore, useAvisoStore };
}

const textosDosAvisos = (avisos: { texto: string }[]) => avisos.map((aviso) => aviso.texto);

beforeEach(() => {
  vi.clearAllMocks();
  ia.pedirIa.mockResolvedValue(RESPOSTA);
  banco.salvarLeitura.mockResolvedValue(undefined);
  banco.lerBanco.mockResolvedValue({ versao: 1, leituras: {} });
});

describe('bancoStore', () => {
  it('carregar ignora leituras inválidas', async () => {
    const { useBancoStore } = await novosStores();
    await useBancoStore.getState().lerLocais(locais().slice(0, 1));
    const valida = Object.values(useBancoStore.getState().leituras)[0];
    banco.lerBanco.mockResolvedValue({ versao: 1, leituras: { [valida!.id]: valida, Velha: { descricao: 'sem id' } } });

    const { useBancoStore: outro } = await novosStores();

    expect(Object.keys(outro.getState().leituras)).toEqual([valida!.id]);
    expect(outro.getState().carregado).toBe(true);
  });

  it('lê os locais em sequência e salva cada leitura', async () => {
    const { useBancoStore, useAvisoStore } = await novosStores();
    const lista = locais();
    let emAndamento = 0;
    ia.pedirIa.mockImplementation(async () => {
      emAndamento++;
      expect(emAndamento).toBe(1);
      await Promise.resolve();
      emAndamento--;
      return RESPOSTA;
    });

    await useBancoStore.getState().lerLocais(lista);

    expect(ia.pedirIa).toHaveBeenCalledTimes(3);
    expect(ia.pedirIa.mock.calls[0]![0]).toMatchObject({ provedor: 'claude', modelo: 'claude-haiku-5-5' });
    expect(banco.salvarLeitura.mock.calls.map((chamada) => chamada[0])).toEqual(lista.map((local) => local.id));
    expect(Object.keys(useBancoStore.getState().leituras).sort()).toEqual(lista.map((local) => local.id).sort());
    expect(useBancoStore.getState().progresso).toBeNull();
    expect(textosDosAvisos(useAvisoStore.getState().avisos)).toEqual(['3 locais lidos']);
  });

  it('resposta quebrada deixa o local com erro e segue para o próximo', async () => {
    const { useBancoStore, useAvisoStore } = await novosStores();
    const lista = locais();
    ia.pedirIa.mockResolvedValueOnce(comTexto('não é json'));

    await useBancoStore.getState().lerLocais(lista);

    const { erros, leituras } = useBancoStore.getState();
    expect(erros[lista[0]!.id]).toBe('A IA não devolveu um JSON válido.');
    expect(Object.keys(leituras)).toHaveLength(2);
    expect(textosDosAvisos(useAvisoStore.getState().avisos)).toEqual(['2 lidos, 1 com erro']);
  });

  it('chave recusada para a fila na hora', async () => {
    const { useBancoStore, useAvisoStore } = await novosStores();
    ia.pedirIa.mockRejectedValueOnce({ tipo: 'chave', mensagem: 'A chave do Claude foi recusada.' });

    await useBancoStore.getState().lerLocais(locais());

    expect(ia.pedirIa).toHaveBeenCalledTimes(1);
    expect(banco.salvarLeitura).not.toHaveBeenCalled();
    expect(useBancoStore.getState().progresso).toBeNull();
    expect(textosDosAvisos(useAvisoStore.getState().avisos)).toContain('A chave do Claude foi recusada.');
  });

  it('limite de uso também para', async () => {
    const { useBancoStore } = await novosStores();
    ia.pedirIa
      .mockResolvedValueOnce(RESPOSTA)
      .mockRejectedValueOnce({ tipo: 'limite', mensagem: 'Limite de uso do Claude atingido.' });

    const lista = locais();
    await useBancoStore.getState().lerLocais(lista);

    expect(ia.pedirIa).toHaveBeenCalledTimes(2);
    expect(Object.keys(useBancoStore.getState().leituras)).toEqual([lista[0]!.id]);
  });

  it('parar mantém o que já foi lido', async () => {
    const { useBancoStore, useAvisoStore } = await novosStores();
    let chamada = 0;
    ia.pedirIa.mockImplementation(async () => {
      chamada++;
      if (chamada === 2) useBancoStore.getState().parar();
      return RESPOSTA;
    });

    const lista = locais();
    await useBancoStore.getState().lerLocais(lista);

    expect(ia.pedirIa).toHaveBeenCalledTimes(2);
    expect(Object.keys(useBancoStore.getState().leituras).sort()).toEqual([lista[0]!.id, lista[1]!.id].sort());
    expect(textosDosAvisos(useAvisoStore.getState().avisos)).toEqual(['Leitura parada: 2 locais lidos.']);
  });

  it('uma segunda leitura enquanto a primeira roda é ignorada', async () => {
    const { useBancoStore } = await novosStores();
    const primeira = useBancoStore.getState().lerLocais(locais());
    await useBancoStore.getState().lerLocais(locais());
    await primeira;
    expect(ia.pedirIa).toHaveBeenCalledTimes(3);
  });

  it('sem provedor não pede nada e avisa', async () => {
    const { useBancoStore, useBibliotecaStore, useAvisoStore } = await novosStores();
    useBibliotecaStore.setState({ ia: { provedor: null, modelos: {} } });

    await useBancoStore.getState().lerLocais(locais());

    expect(ia.pedirIa).not.toHaveBeenCalled();
    expect(textosDosAvisos(useAvisoStore.getState().avisos)).toEqual([
      'Escolha o provedor e o modelo em Configurações de IA.',
    ]);
  });

  it('naoLidos tira os que já têm leitura', async () => {
    const { useBancoStore, naoLidos } = await novosStores();
    const lista = locais();
    await useBancoStore.getState().lerLocais(lista.slice(1, 2));
    expect(naoLidos(lista, useBancoStore.getState().leituras)).toEqual([lista[0], lista[2]]);
  });
});

describe('bancoStore: banco que não abriu ou não grava', () => {
  it('falha ao gravar para a fila, para não pagar leituras que se perdem', async () => {
    const { useBancoStore, useAvisoStore } = await novosStores();
    banco.salvarLeitura.mockRejectedValue('Não foi possível guardar a leitura do banco: disco cheio');

    await useBancoStore.getState().lerLocais(locais());

    expect(ia.pedirIa).toHaveBeenCalledTimes(1);
    expect(useBancoStore.getState().leituras).toEqual({});
    expect(textosDosAvisos(useAvisoStore.getState().avisos)).toContain(
      'Não foi possível guardar a leitura do banco: disco cheio',
    );
  });

  it('antes de carregar as leituras feitas, não lê nada', async () => {
    const { useBancoStore } = await novosStores({ carregado: false });
    await useBancoStore.getState().lerLocais(locais());
    expect(ia.pedirIa).not.toHaveBeenCalled();
  });

  it('banco que não abriu guarda o erro e não deixa ler; carregar de novo resolve', async () => {
    banco.lerBanco.mockRejectedValueOnce('Não foi possível ler as leituras do banco: acesso negado');
    const { useBancoStore } = await novosStores();
    expect(useBancoStore.getState().erroAoCarregar).toBe('Não foi possível ler as leituras do banco: acesso negado');

    await useBancoStore.getState().lerLocais(locais());
    expect(ia.pedirIa).not.toHaveBeenCalled();

    await useBancoStore.getState().carregar();
    expect(useBancoStore.getState().erroAoCarregar).toBeNull();
  });
});
