import { beforeEach, describe, expect, it, vi } from 'vitest';
import { criarItens, type ItemBiblioteca } from '../biblioteca/itens';
import type { LeituraMapa } from '../gerador/leitura';
import type { JanelaCota } from '../platform/ia';

const ia = vi.hoisted(() => ({ pedirIa: vi.fn(), cotaIa: vi.fn(), situacaoAssinatura: vi.fn() }));
vi.mock('../platform/ia', async (original) => ({ ...(await original<typeof import('../platform/ia')>()), ...ia }));

const banco = vi.hoisted(() => ({ lerBanco: vi.fn(), salvarLeitura: vi.fn(), esquecerLeitura: vi.fn() }));
vi.mock('../platform/banco', () => banco);

const generico = vi.hoisted(() => ({ garantirTokenGenerico: vi.fn() }));
vi.mock('../platform/tokenGenerico', () => generico);

const M = 'C:/Croqui/mapas';
const T = 'C:/Croqui/tokens';
const P = 'C:/Croqui/props';

const [mapa] = criarItens({ caminho: M, categoria: 'mapas' }, [
  { caminho: `${M}/Porão 4x3/porao.jpg`, larguraPx: 560, alturaPx: 420 },
]) as [ItemBiblioteca];
const tokens = criarItens({ caminho: T, categoria: 'tokens' }, [
  { caminho: `${T}/Criaturas/Zumbi de Sangue.png`, larguraPx: 256, alturaPx: 256 },
]);

const props = criarItens({ caminho: P, categoria: 'props' }, [
  { caminho: `${P}/Símbolos e Rituais/pentagrama_vermelho.png`, larguraPx: 400, alturaPx: 400 },
  { caminho: `${P}/Sangue, Manchas e Sujeira/mancha_sangue.png`, larguraPx: 200, alturaPx: 200 },
]);

const sessao = (usado: number): JanelaCota[] => [{ janela: 'sessao', usado, renova: null }];

function plano(mudar: Record<string, unknown> = {}) {
  return {
    texto: JSON.stringify({
      nome: 'Porão do ritual',
      locais: ['L1'],
      lado: 'leste',
      tokens: [
        {
          nome: 'Zumbi de Sangue',
          categoria: 'criatura',
          quantidade: 1,
          tamanho: 1,
          descricao: 'Fome.',
          onde: 'Sala',
          etiquetas: ['zumbi'],
        },
      ],
      props: [],
      ...mudar,
    }),
    cota: null,
  };
}

/** Stores novos, com um local lido no banco e um token na biblioteca. */
async function novosStores({ conexao = 'api' as 'api' | 'assinatura', comProps = true } = {}) {
  vi.resetModules();
  const { useGeradorStore } = await import('./geradorStore');
  const { useBibliotecaStore } = await import('./bibliotecaStore');
  const { useBancoStore } = await import('./bancoStore');
  const { useMapaStore } = await import('./mapaStore');
  const { useAvisoStore } = await import('./avisoStore');
  const { agruparLocais } = await import('../biblioteca/locais');
  const [local] = agruparLocais([mapa]);
  const leitura: LeituraMapa = {
    id: local!.id,
    arquivo: mapa.caminho,
    larguraPx: 560,
    alturaPx: 420,
    grade: { colunas: 4, linhas: 3, origem: 'nome' },
    descricao: 'Um porão.',
    etiquetas: ['porao'],
    comodos: [{ nome: 'Sala', x: 0, y: 0, w: 4, h: 3 }],
    ocupacao: ['....', '....', '....'],
    passagens: [],
    provedor: 'claude',
    modelo: 'opus',
    lidoEm: 0,
    avisos: [],
  };
  useBibliotecaStore.setState({
    ia: { provedor: 'claude', modelos: {}, conexoes: { claude: conexao } },
    conteudo: {
      [M]: { estado: 'pronta', itens: [mapa] },
      [T]: { estado: 'pronta', itens: tokens },
      ...(comProps ? { [P]: { estado: 'pronta' as const, itens: props } } : {}),
    },
  });
  useBancoStore.setState({ leituras: { [leitura.id]: leitura }, carregado: true });
  return { useGeradorStore, useBibliotecaStore, useBancoStore, useMapaStore, useAvisoStore };
}

const textos = (avisos: { texto: string }[]) => avisos.map((aviso) => aviso.texto);

beforeEach(() => {
  vi.clearAllMocks();
  ia.pedirIa.mockResolvedValue(plano());
  ia.cotaIa.mockResolvedValue(null);
  ia.situacaoAssinatura.mockResolvedValue('pronto');
  generico.garantirTokenGenerico.mockImplementation(async (categoria: string) => ({
    arquivo: `C:/dados/tokens-genericos/${categoria}-x.png`,
    larguraPx: 256,
    alturaPx: 256,
  }));
});

describe('geradorStore', () => {
  it('gera o mapa com uma chamada de texto e o abre', async () => {
    const { useGeradorStore, useMapaStore, useAvisoStore } = await novosStores();

    const aberto = await useGeradorStore.getState().gerar('Um porão com um zumbi', { povoar: true, decorar: true });

    expect(aberto).toBe(true);
    expect(ia.pedirIa).toHaveBeenCalledTimes(1);
    expect(ia.pedirIa.mock.calls[0]![0]).toMatchObject({ provedor: 'claude', modelo: 'claude-haiku-5-5', imagem: null });
    const gerado = useMapaStore.getState().historico!.presente;
    expect(gerado.nome).toBe('Porão do ritual');
    expect(gerado.geracao).toEqual({ descricao: 'Um porão com um zumbi' });
    expect(gerado.tokens.map((t) => t.nome)).toEqual(['Zumbi de Sangue']);
    const imagem = gerado.imagens[gerado.tokens[0]!.imagemId];
    expect(imagem?.arquivo).toBe(`${T}/Criaturas/Zumbi de Sangue.png`);
    expect(generico.garantirTokenGenerico).not.toHaveBeenCalled();
    expect(useGeradorStore.getState()).toMatchObject({ fase: 'parado', erro: null });
    expect(textos(useAvisoStore.getState().avisos)).toEqual(['Mapa gerado com 1 token.']);
  });

  it('cancelar antes da resposta descarta o mapa', async () => {
    const { useGeradorStore, useMapaStore } = await novosStores();
    const antes = useMapaStore.getState().aberturas;
    let responder: (valor: unknown) => void = () => {};
    ia.pedirIa.mockReturnValue(new Promise((resolver) => (responder = resolver)));

    const pedido = useGeradorStore.getState().gerar('Um porão', { povoar: true, decorar: true });
    await vi.waitFor(() => expect(ia.pedirIa).toHaveBeenCalled());
    expect(useGeradorStore.getState().fase).toBe('pedindo');
    useGeradorStore.getState().cancelar();
    responder(plano());

    expect(await pedido).toBe(false);
    expect(useMapaStore.getState().aberturas).toBe(antes);
    expect(useGeradorStore.getState().fase).toBe('parado');
  });

  it('erro que chega depois de cancelar não mexe no pedido seguinte', async () => {
    const { useGeradorStore, useMapaStore } = await novosStores();
    let falharA: (erro: unknown) => void = () => {};
    let responderB: (valor: unknown) => void = () => {};
    ia.pedirIa
      .mockReturnValueOnce(new Promise((_, rejeitar) => (falharA = rejeitar)))
      .mockReturnValueOnce(new Promise((resolver) => (responderB = resolver)));

    const a = useGeradorStore.getState().gerar('Um porão', { povoar: true, decorar: true });
    await vi.waitFor(() => expect(ia.pedirIa).toHaveBeenCalledTimes(1));
    useGeradorStore.getState().cancelar();
    const b = useGeradorStore.getState().gerar('Um porão', { povoar: true, decorar: true });
    await vi.waitFor(() => expect(ia.pedirIa).toHaveBeenCalledTimes(2));
    falharA({ tipo: 'rede', mensagem: 'Demorou demais.' });

    expect(await a).toBe(false);
    expect(useGeradorStore.getState()).toMatchObject({ fase: 'pedindo', erro: null });
    responderB(plano());
    expect(await b).toBe(true);
    expect(useMapaStore.getState().historico!.presente.nome).toBe('Porão do ritual');
  });

  it('o mapa gerado abre como não salvo: trocar por outro pergunta antes', async () => {
    const { useGeradorStore, useMapaStore } = await novosStores();
    const { temAlteracoes } = await import('./mapaStore');
    expect(await useGeradorStore.getState().gerar('Um porão', { povoar: true, decorar: true })).toBe(true);
    expect(temAlteracoes(useMapaStore.getState())).toBe(true);
  });

  it('login com chave de API recusa sem pedir à IA', async () => {
    const { useGeradorStore } = await novosStores({ conexao: 'assinatura' });
    ia.situacaoAssinatura.mockResolvedValue('loginApi');

    expect(await useGeradorStore.getState().gerar('Um porão', { povoar: true, decorar: true })).toBe(false);

    expect(ia.pedirIa).not.toHaveBeenCalled();
    expect(useGeradorStore.getState().erro).toContain('chave de API');
  });

  it('cota esgotada recusa', async () => {
    const { useGeradorStore } = await novosStores({ conexao: 'assinatura' });
    ia.cotaIa.mockResolvedValue(sessao(100));

    expect(await useGeradorStore.getState().gerar('Um porão', { povoar: true, decorar: true })).toBe(false);

    expect(ia.pedirIa).not.toHaveBeenCalled();
    expect(useGeradorStore.getState().erro).toBe('Você já usou 100% da sessão do Claude.');
  });

  it('cota alta pede confirmação', async () => {
    const { useGeradorStore } = await novosStores({ conexao: 'assinatura' });
    ia.cotaIa.mockResolvedValue(sessao(92));

    expect(await useGeradorStore.getState().gerar('Um porão', { povoar: true, decorar: true })).toBe(false);
    expect(ia.pedirIa).not.toHaveBeenCalled();
    expect(useGeradorStore.getState().erro).toBe('A cota está em 92%. Confirme para gerar mesmo assim.');

    expect(await useGeradorStore.getState().gerar('Um porão', { povoar: true, decorar: true, aceitaCotaAlta: true })).toBe(true);
    expect(ia.pedirIa).toHaveBeenCalledTimes(1);
    expect(ia.pedirIa.mock.calls[0]![0]).toMatchObject({ conexao: 'assinatura', modelo: 'sonnet' });
  });

  it('erro da IA vira a mensagem dele', async () => {
    const { useGeradorStore, useMapaStore } = await novosStores();
    const antes = useMapaStore.getState().aberturas;
    ia.pedirIa.mockRejectedValue({ tipo: 'limite', mensagem: 'Limite de uso do Claude.' });

    expect(await useGeradorStore.getState().gerar('Um porão', { povoar: true, decorar: true })).toBe(false);

    expect(useGeradorStore.getState()).toMatchObject({ fase: 'parado', erro: 'Limite de uso do Claude.' });
    expect(useMapaStore.getState().aberturas).toBe(antes);
  });

  it('token sem imagem no banco usa o token genérico', async () => {
    const { useGeradorStore, useMapaStore, useAvisoStore } = await novosStores();
    const semImagem = (nome: string) => ({
      nome,
      categoria: 'npc',
      quantidade: 1,
      tamanho: 1,
      descricao: '',
      onde: 'qualquer',
      etiquetas: [],
    });
    ia.pedirIa.mockResolvedValue(plano({ tokens: [semImagem('Delegado Ramos'), semImagem('Padre')] }));

    expect(await useGeradorStore.getState().gerar('Um porão', { povoar: true, decorar: true })).toBe(true);

    expect(generico.garantirTokenGenerico.mock.calls).toEqual([
      ['npc', 'Delegado Ramos'],
      ['npc', 'Padre'],
    ]);
    expect(useMapaStore.getState().historico!.presente.tokens).toHaveLength(2);
    expect(textos(useAvisoStore.getState().avisos)).toEqual([
      'Mapa gerado com 2 tokens.\n2 tokens sem imagem no banco ficaram com o token genérico.',
    ]);
  });

  it('decora com os props do banco e avisa os que não acharam imagem', async () => {
    const { useGeradorStore, useMapaStore, useAvisoStore } = await novosStores();
    const prop = (nome: string, tamanho: number, etiquetas: string[]) => ({
      nome,
      quantidade: 1,
      tamanho,
      piso: true,
      onde: 'Sala',
      etiquetas,
    });
    const zumbis = JSON.parse(plano().texto).tokens.map((t: object) => ({ ...t, quantidade: 3 }));
    ia.pedirIa.mockResolvedValue(
      plano({
        tokens: zumbis,
        props: [
          prop('Pentagrama de sangue', 2, ['pentagrama']),
          prop('Mancha de sangue', 1, ['sangue']),
          prop('Vela negra', 1, ['vela']),
        ],
      }),
    );

    expect(await useGeradorStore.getState().gerar('Um ritual', { povoar: true, decorar: true })).toBe(true);

    expect(ia.pedirIa.mock.calls[0]![0].texto).toContain(
      'Props do banco:\nSangue, Manchas e Sujeira: mancha, sangue\nSímbolos e Rituais: pentagrama',
    );
    const gerado = useMapaStore.getState().historico!.presente;
    expect(gerado.props.map((p) => p.nome)).toEqual(['Pentagrama de sangue', 'Mancha de sangue']);
    expect(gerado.imagens[gerado.props[0]!.imagemId]!.arquivo).toBe(`${P}/Símbolos e Rituais/pentagrama_vermelho.png`);
    expect(textos(useAvisoStore.getState().avisos)).toEqual([
      'Mapa gerado com 3 tokens e 2 props.\n1 prop sem imagem no banco ficou de fora: Vela negra.',
    ]);
  });

  it('sem pasta de props, o pedido avisa a IA e o mapa sai sem props', async () => {
    const { useGeradorStore, useMapaStore } = await novosStores({ comProps: false });

    expect(await useGeradorStore.getState().gerar('Um ritual', { povoar: true, decorar: true })).toBe(true);

    expect(ia.pedirIa.mock.calls[0]![0].texto).toContain('Sem props no banco: devolva props como lista vazia.');
    expect(useMapaStore.getState().historico!.presente.props).toEqual([]);
  });

  it('sem decorar, o pedido diz para não decorar', async () => {
    const { useGeradorStore } = await novosStores();
    expect(await useGeradorStore.getState().gerar('Um ritual', { povoar: true, decorar: false })).toBe(true);
    expect(ia.pedirIa.mock.calls[0]![0].texto).toContain('Não decore: devolva props como lista vazia.');
  });

  it('recusa sem locais lidos e durante a leitura do banco', async () => {
    const { useGeradorStore, useBancoStore } = await novosStores();
    useBancoStore.setState({ progresso: { total: 1, feitos: 0, atual: null, inicioDoAtual: null, pausa: null, parando: false } });
    expect(await useGeradorStore.getState().gerar('Um porão', { povoar: true, decorar: true })).toBe(false);
    expect(useGeradorStore.getState().erro).toBe('Espere a leitura do banco terminar.');

    useBancoStore.setState({ progresso: null, leituras: {} });
    expect(await useGeradorStore.getState().gerar('Um porão', { povoar: true, decorar: true })).toBe(false);
    expect(useGeradorStore.getState().erro).toBe('Nenhum local lido no banco. Leia alguns em Ler o banco.');
    expect(ia.pedirIa).not.toHaveBeenCalled();
  });
});
