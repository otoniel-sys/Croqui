import { beforeEach, describe, expect, it, vi } from 'vitest';
import { criarItens, type ItemBiblioteca } from '../biblioteca/itens';
import { agruparLocais, type Local } from '../biblioteca/locais';
import type { JanelaCota } from '../platform/ia';

const ia = vi.hoisted(() => ({ pedirIa: vi.fn(), cotaIa: vi.fn(), situacaoAssinatura: vi.fn() }));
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

const sessao = (usado: number): JanelaCota[] => [{ janela: 'sessao', usado, renova: null }];
/** Resposta do Claude Code, que traz a cota junto. */
const comCota = (usado: number) => ({ ...RESPOSTA, cota: sessao(usado) });

/** Stores novos, com o banco já carregado (vazio) e o Claude escolhido. */
async function novosStores({ carregado = true, conexao = 'api' as 'api' | 'assinatura' } = {}) {
  vi.resetModules();
  const { useBancoStore, naoLidos } = await import('./bancoStore');
  const { useBibliotecaStore } = await import('./bibliotecaStore');
  const { useAvisoStore } = await import('./avisoStore');
  const { useUiStore } = await import('./uiStore');
  useBibliotecaStore.setState({ ia: { provedor: 'claude', modelos: {}, conexoes: { claude: conexao } } });
  if (carregado) await useBancoStore.getState().carregar();
  return { useBancoStore, naoLidos, useBibliotecaStore, useAvisoStore, useUiStore };
}

const textosDosAvisos = (avisos: { texto: string }[]) => avisos.map((aviso) => aviso.texto);

beforeEach(() => {
  vi.clearAllMocks();
  ia.pedirIa.mockResolvedValue(RESPOSTA);
  ia.cotaIa.mockResolvedValue(null);
  ia.situacaoAssinatura.mockResolvedValue('pronto');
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
    expect(useBancoStore.getState().motivoDaParada).toBe('A chave do Claude foi recusada.');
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

  it('naoLidos aceita a leitura antiga do mesmo arquivo com a mesma grade', async () => {
    const { useBancoStore, naoLidos } = await novosStores();
    const lista = locais();
    await useBancoStore.getState().lerLocais(lista.slice(1, 2));
    const leitura = useBancoStore.getState().leituras[lista[1]!.id]!;
    const leituras = { 'id-que-mudou': { ...leitura, id: 'id-que-mudou' } };
    expect(naoLidos(lista, leituras)).toEqual([lista[0], lista[2]]);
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

describe('bancoStore: três erros seguidos', () => {
  const quebrada = comTexto('não é json');

  it('param a fila', async () => {
    const { useBancoStore, useAvisoStore } = await novosStores();
    ia.pedirIa.mockResolvedValue(quebrada);
    await useBancoStore.getState().lerLocais([...locais(), ...locais()]);
    expect(ia.pedirIa).toHaveBeenCalledTimes(3);
    expect(textosDosAvisos(useAvisoStore.getState().avisos)).toEqual([
      'Três locais seguidos deram erro. A leitura parou para não gastar à toa.',
    ]);
    expect(useBancoStore.getState().motivoDaParada).toMatch(/^Três locais seguidos/);
    ia.pedirIa.mockResolvedValue(RESPOSTA);
    await useBancoStore.getState().lerLocais(locais());
    expect(useBancoStore.getState().motivoDaParada).toBeNull();
  });

  it('um acerto no meio zera a conta', async () => {
    const { useBancoStore } = await novosStores();
    ia.pedirIa
      .mockResolvedValueOnce(quebrada)
      .mockResolvedValueOnce(RESPOSTA)
      .mockResolvedValueOnce(quebrada)
      .mockResolvedValueOnce(quebrada);
    await useBancoStore.getState().lerLocais([...locais(), ...locais()]);
    expect(ia.pedirIa).toHaveBeenCalledTimes(6);
  });
});

describe('bancoStore: assinatura', () => {
  const pausado = (store: { getState: () => { progresso: { pausa: string | null } | null } }) =>
    vi.waitFor(() => expect(store.getState().progresso?.pausa).toBeTruthy());

  it('a leitura salva diz que foi pela assinatura', async () => {
    const { useBancoStore } = await novosStores({ conexao: 'assinatura' });
    await useBancoStore.getState().lerLocais(locais().slice(0, 1));
    expect(ia.pedirIa.mock.calls[0]![0]).toMatchObject({ conexao: 'assinatura', modelo: 'opus' });
    expect(banco.salvarLeitura.mock.calls[0]![1]).toMatchObject({ conexao: 'assinatura' });
  });

  it('em 90% pausa, abre a janela e só segue com o OK; não pergunta de novo', async () => {
    const { useBancoStore, useUiStore } = await novosStores({ conexao: 'assinatura' });
    ia.pedirIa.mockResolvedValueOnce(comCota(91)).mockResolvedValue(comCota(93));

    const leitura = useBancoStore.getState().lerLocais(locais());
    await pausado(useBancoStore);
    expect(useBancoStore.getState().progresso?.pausa).toBe('Você já usou 91% da sessão do Claude.');
    expect(ia.pedirIa).toHaveBeenCalledTimes(1);
    expect(useUiStore.getState().dialogo).toEqual({ tipo: 'lerBanco' });

    useBancoStore.getState().continuar();
    await leitura;
    expect(ia.pedirIa).toHaveBeenCalledTimes(3);
  });

  it('a pausa não troca uma janela que o usuário abriu', async () => {
    const { useBancoStore, useUiStore } = await novosStores({ conexao: 'assinatura' });
    useUiStore.getState().abrirNovoMapa();
    ia.pedirIa.mockResolvedValue(comCota(91));
    const leitura = useBancoStore.getState().lerLocais(locais());
    await pausado(useBancoStore);
    expect(useUiStore.getState().dialogo?.tipo).toBe('novoMapa');

    // Trocar uma janela por outra ainda não é hora; quando todas fecham, a pergunta aparece.
    useUiStore.getState().fecharDialogo();
    useUiStore.getState().abrirConfiguracoesIa();
    await new Promise((resolver) => setTimeout(resolver, 5));
    expect(useUiStore.getState().dialogo?.tipo).toBe('configuracoesIa');
    useUiStore.getState().fecharDialogo();
    await vi.waitFor(() => expect(useUiStore.getState().dialogo?.tipo).toBe('lerBanco'));

    // Fechar a própria pergunta é escolha do usuário.
    useUiStore.getState().fecharDialogo();
    await new Promise((resolver) => setTimeout(resolver, 5));
    expect(useUiStore.getState().dialogo).toBeNull();
    useBancoStore.getState().parar();
    await leitura;
  });

  it('parar na pausa mantém o que já foi lido', async () => {
    const { useBancoStore, useAvisoStore } = await novosStores({ conexao: 'assinatura' });
    ia.pedirIa.mockResolvedValue(comCota(91));
    const leitura = useBancoStore.getState().lerLocais(locais());
    await pausado(useBancoStore);
    useBancoStore.getState().parar();
    await leitura;
    expect(ia.pedirIa).toHaveBeenCalledTimes(1);
    expect(useBancoStore.getState().progresso).toBeNull();
    expect(Object.keys(useBancoStore.getState().leituras)).toHaveLength(1);
    expect(textosDosAvisos(useAvisoStore.getState().avisos)).toContain('Leitura parada: 1 local lido.');
  });

  it('no último local não há o que pausar', async () => {
    const { useBancoStore } = await novosStores({ conexao: 'assinatura' });
    ia.pedirIa.mockResolvedValue(comCota(91));
    await useBancoStore.getState().lerLocais(locais().slice(0, 1));
    expect(useBancoStore.getState().progresso).toBeNull();
  });

  it('começando em 92% sem o aviso na tela, pausa antes do primeiro local', async () => {
    const { useBancoStore } = await novosStores({ conexao: 'assinatura' });
    ia.cotaIa.mockResolvedValue(sessao(92));
    ia.pedirIa.mockResolvedValue(comCota(93));
    const leitura = useBancoStore.getState().lerLocais(locais());
    await pausado(useBancoStore);
    expect(ia.pedirIa).not.toHaveBeenCalled();
    useBancoStore.getState().continuar();
    await leitura;
    expect(ia.pedirIa).toHaveBeenCalledTimes(3);
  });

  it('começando em 100%, não manda nenhum pedido', async () => {
    const { useBancoStore } = await novosStores({ conexao: 'assinatura' });
    ia.cotaIa.mockResolvedValue(sessao(100));
    await useBancoStore.getState().lerLocais(locais(), { avisadoDaCota: true });
    expect(ia.pedirIa).not.toHaveBeenCalled();
    expect(useBancoStore.getState().motivoDaParada).toBe('Você já usou 100% da sessão do Claude.');
  });

  it('login que vira cobrado no meio da fila para antes do próximo local', async () => {
    const { useBancoStore } = await novosStores({ conexao: 'assinatura' });
    ia.pedirIa.mockImplementation(async () => {
      ia.situacaoAssinatura.mockResolvedValue('loginApi');
      return RESPOSTA;
    });
    await useBancoStore.getState().lerLocais(locais());
    expect(ia.pedirIa).toHaveBeenCalledTimes(1);
    expect(useBancoStore.getState().motivoDaParada).toMatch(/cobrada à parte/);
  });

  it('o resultado fica guardado até o usuário fechar', async () => {
    const { useBancoStore } = await novosStores({ conexao: 'assinatura' });
    const lista = locais();
    await useBancoStore.getState().lerLocais(lista);
    expect(useBancoStore.getState().ultimaLeitura).toEqual(lista);
    useBancoStore.getState().esquecerResultado();
    expect(useBancoStore.getState().ultimaLeitura).toBeNull();
  });

  it('começando em 92%, a confirmação já valeu: não pausa', async () => {
    const { useBancoStore } = await novosStores({ conexao: 'assinatura' });
    ia.cotaIa.mockResolvedValue(sessao(92));
    ia.pedirIa.mockResolvedValue(comCota(94));
    await useBancoStore.getState().lerLocais(locais(), { avisadoDaCota: true });
    expect(ia.pedirIa).toHaveBeenCalledTimes(3);
  });

  it('em 100% para sem perguntar', async () => {
    const { useBancoStore } = await novosStores({ conexao: 'assinatura' });
    ia.pedirIa.mockResolvedValue(comCota(100));
    await useBancoStore.getState().lerLocais(locais());
    expect(ia.pedirIa).toHaveBeenCalledTimes(1);
    expect(useBancoStore.getState().progresso).toBeNull();
    expect(useBancoStore.getState().motivoDaParada).toBe('Você já usou 100% da sessão do Claude.');
  });

  it('sem a cota na resposta (Gemini), pergunta ao programa', async () => {
    const { useBancoStore } = await novosStores({ conexao: 'assinatura' });
    ia.cotaIa.mockResolvedValueOnce(sessao(14)).mockResolvedValueOnce(sessao(17)).mockResolvedValue(sessao(20));
    await useBancoStore.getState().lerLocais(locais().slice(0, 2));
    expect(useBancoStore.getState().ultimoGasto).toBe(6);
  });

  it('sem saber a cota, lê do mesmo jeito', async () => {
    const { useBancoStore } = await novosStores({ conexao: 'assinatura' });
    await useBancoStore.getState().lerLocais(locais());
    expect(ia.pedirIa).toHaveBeenCalledTimes(3);
    expect(useBancoStore.getState().ultimoGasto).toBeNull();
  });

  it('pela chave, não consulta login nem cota', async () => {
    const { useBancoStore } = await novosStores();
    ia.pedirIa.mockResolvedValue(comCota(95));
    await useBancoStore.getState().lerLocais(locais());
    expect(ia.pedirIa).toHaveBeenCalledTimes(3);
    expect(ia.cotaIa).not.toHaveBeenCalled();
    expect(ia.situacaoAssinatura).not.toHaveBeenCalled();
  });

  it.each(['loginApi', 'semLogin', 'naoEncontrado', 'desconhecido'])('login %s não lê nada e avisa', async (situacao) => {
    const { useBancoStore, useAvisoStore } = await novosStores({ conexao: 'assinatura' });
    ia.situacaoAssinatura.mockResolvedValue(situacao);
    await useBancoStore.getState().lerLocais(locais());
    expect(ia.pedirIa).not.toHaveBeenCalled();
    expect(useBancoStore.getState().progresso).toBeNull();
    expect(useAvisoStore.getState().avisos.map((aviso) => aviso.tipo)).toEqual(['erro']);
    expect(useBancoStore.getState().motivoDaParada).toBe(useAvisoStore.getState().avisos[0]!.texto);
  });

  it('login desconhecido lê com o OK do usuário', async () => {
    const { useBancoStore } = await novosStores({ conexao: 'assinatura' });
    ia.situacaoAssinatura.mockResolvedValue('desconhecido');
    await useBancoStore.getState().lerLocais(locais(), { aceitaLoginDesconhecido: true });
    expect(ia.pedirIa).toHaveBeenCalledTimes(3);
  });
});

describe('revisarLeitura', () => {
  it('grava a ocupação revista com a hora da revisão', async () => {
    const { useBancoStore } = await novosStores();
    await useBancoStore.getState().lerLocais(locais().slice(0, 1));
    const [lida] = Object.values(useBancoStore.getState().leituras);
    banco.salvarLeitura.mockClear();
    vi.spyOn(Date, 'now').mockReturnValue(1234);

    await useBancoStore.getState().revisarLeitura(lida!.id, ['#...', '....', '...#']);

    const revista = useBancoStore.getState().leituras[lida!.id];
    expect(revista).toMatchObject({ ocupacao: ['#...', '....', '...#'], revisadoEm: 1234, descricao: lida!.descricao });
    expect(banco.salvarLeitura).toHaveBeenCalledWith(lida!.id, revista);
    vi.restoreAllMocks();
  });

  it('recusa ocupação de outro tamanho, sem gravar', async () => {
    const { useBancoStore } = await novosStores();
    await useBancoStore.getState().lerLocais(locais().slice(0, 1));
    const [lida] = Object.values(useBancoStore.getState().leituras);
    banco.salvarLeitura.mockClear();

    await expect(useBancoStore.getState().revisarLeitura(lida!.id, ['....', '....'])).rejects.toThrow(
      'A ocupação não tem o tamanho da grade (4 × 3).',
    );
    await expect(useBancoStore.getState().revisarLeitura(lida!.id, ['....', '.....', '....'])).rejects.toThrow();
    expect(banco.salvarLeitura).not.toHaveBeenCalled();
    expect(useBancoStore.getState().leituras[lida!.id]).toEqual(lida);
  });
});
