import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mapaDeExemplo } from '../model/mapaDeExemplo';
import { moverObjetos } from '../model/operacoes';
import { jaAvisada } from '../editor/imagensAvisadas';
import { useAvisoStore } from '../store/avisoStore';
import { temAlteracoes, useMapaStore } from '../store/mapaStore';
import { useUiStore } from '../store/uiStore';

const plataforma = vi.hoisted(() => ({
  salvarProjeto: vi.fn(),
  lerProjeto: vi.fn(),
  escolherArquivoParaAbrir: vi.fn(),
  escolherOndeSalvar: vi.fn(),
  existeArquivo: vi.fn(),
  confirmarSubstituir: vi.fn(),
}));
vi.mock('../platform/projeto', () => plataforma);

// Meus mapas grava na configuração da biblioteca: aqui ela fica só na memória.
vi.mock('../platform/biblioteca', () => ({
  lerConfig: vi.fn().mockResolvedValue({ config: { versao: 1, pastas: [], favoritos: [], mapas: [] }, aviso: null }),
  salvarConfig: vi.fn().mockResolvedValue(undefined),
  listarImagens: vi.fn(),
  escolherPasta: vi.fn(),
  esquecerMiniaturas: vi.fn(),
}));

const { abrirArquivo, protegerAlteracoes, salvar } = await import('./acoes');
const { useBibliotecaStore } = await import('../store/bibliotecaStore');
await useBibliotecaStore.getState().iniciar();

const meusMapas = () => useBibliotecaStore.getState().mapas.map(({ caminho, nome }) => ({ caminho, nome }));

const avisos = () => useAvisoStore.getState().avisos;
const pendente = () => temAlteracoes(useMapaStore.getState());
const mexer = () => useMapaStore.getState().alterar((m) => moverObjetos(m, ['t1'], 1, 0));
const presente = () => useMapaStore.getState().historico?.presente;

/** Promessa que o teste resolve quando quiser. */
function adiada<T>() {
  let resolver!: (valor: T) => void;
  const promessa = new Promise<T>((r) => (resolver = r));
  return { promessa, resolver };
}

beforeEach(() => {
  vi.clearAllMocks();
  useAvisoStore.setState({ avisos: [] });
  useUiStore.setState({ dialogo: null });
  useBibliotecaStore.setState({ mapas: [] });
  useMapaStore.getState().abrirMapa(mapaDeExemplo());
  plataforma.salvarProjeto.mockResolvedValue({ faltando: [], copias: {} });
  plataforma.existeArquivo.mockResolvedValue(false);
});

describe('salvar', () => {
  it('sem arquivo, pergunta onde salvar com o nome do mapa e grava com a extensão', async () => {
    plataforma.escolherOndeSalvar.mockResolvedValue('C:/m/Mansao');
    mexer();
    const mapa = presente();

    expect(await salvar()).toBe(true);

    expect(plataforma.escolherOndeSalvar).toHaveBeenCalledWith('Mansão.mapa.json');
    expect(plataforma.salvarProjeto).toHaveBeenCalledWith('C:/m/Mansao.mapa.json', mapa, expect.any(Object));
    expect(useMapaStore.getState().arquivo).toBe('C:/m/Mansao.mapa.json');
    expect(pendente()).toBe(false);
    expect(avisos()).toEqual([expect.objectContaining({ tipo: 'sucesso', texto: 'Mapa salvo em Mansao.mapa.json' })]);
  });

  it('com arquivo, grava direto, sem perguntar', async () => {
    useMapaStore.getState().abrirMapa(mapaDeExemplo(), 'C:/m/Casa.mapa.json');
    expect(await salvar()).toBe(true);
    expect(plataforma.escolherOndeSalvar).not.toHaveBeenCalled();
    expect(plataforma.salvarProjeto).toHaveBeenCalledWith('C:/m/Casa.mapa.json', presente(), expect.any(Object));
  });

  it('cancelar a janela não grava nada', async () => {
    plataforma.escolherOndeSalvar.mockResolvedValue(null);
    expect(await salvar()).toBe(false);
    expect(plataforma.salvarProjeto).not.toHaveBeenCalled();
  });

  it('um segundo salvar enquanto o primeiro roda é ignorado', async () => {
    useMapaStore.getState().abrirMapa(mapaDeExemplo(), 'C:/m/Casa.mapa.json');
    const gravacao = adiada<{ faltando: string[]; copias: Record<string, string> }>();
    plataforma.salvarProjeto.mockReturnValue(gravacao.promessa);

    const primeiro = salvar();
    expect(await salvar()).toBe(false);
    gravacao.resolver({ faltando: [], copias: {} });

    expect(await primeiro).toBe(true);
    expect(plataforma.salvarProjeto).toHaveBeenCalledTimes(1);
  });

  it('mudança feita durante o salvamento continua pendente', async () => {
    useMapaStore.getState().abrirMapa(mapaDeExemplo(), 'C:/m/Casa.mapa.json');
    const gravacao = adiada<{ faltando: string[]; copias: Record<string, string> }>();
    plataforma.salvarProjeto.mockReturnValue(gravacao.promessa);

    const salvando = salvar();
    mexer();
    gravacao.resolver({ faltando: [], copias: {} });
    await salvando;

    expect(pendente()).toBe(true);
  });

  it('falha ao gravar avisa o erro e mantém as alterações pendentes', async () => {
    useMapaStore.getState().abrirMapa(mapaDeExemplo(), 'C:/m/Casa.mapa.json');
    mexer();
    plataforma.salvarProjeto.mockRejectedValue('disco cheio');

    expect(await salvar()).toBe(false);

    expect(pendente()).toBe(true);
    expect(avisos()).toEqual([
      expect.objectContaining({ tipo: 'erro', texto: 'Não foi possível salvar o mapa. disco cheio' }),
    ]);
  });

  it('o salvamento seguinte manda as cópias feitas no anterior', async () => {
    useMapaStore.getState().abrirMapa(mapaDeExemplo(), 'C:/m/Casa.mapa.json');
    const copias = { 'C:/patreon/zumbi.png': 'C:/m/Casa_arquivos/zumbi-3f2a9c1d.png' };
    plataforma.salvarProjeto.mockResolvedValueOnce({ faltando: [], copias });
    await salvar();
    await salvar();
    expect(plataforma.salvarProjeto).toHaveBeenLastCalledWith('C:/m/Casa.mapa.json', presente(), copias);
  });

  it('imagens faltando ao salvar dão um aviso a mais', async () => {
    useMapaStore.getState().abrirMapa(mapaDeExemplo(), 'C:/m/Casa.mapa.json');
    plataforma.salvarProjeto.mockResolvedValue({ faltando: ['C:/x/barril.png'], copias: {} });
    await salvar();
    expect(avisos().map((a) => a.texto)).toContain('1 imagem não foi encontrada: barril.png');
  });
});

describe('abrirArquivo', () => {
  it('abre um mapa válido, guarda o caminho e avisa as imagens faltando uma vez só', async () => {
    const lido = { ...mapaDeExemplo(), nome: 'Casa' };
    plataforma.lerProjeto.mockResolvedValue({ mapa: lido, faltando: ['C:/m/a/barril.png', 'C:/m/a/mesa.png'] });

    await abrirArquivo('C:/m/Casa.mapa.json');

    expect(presente()?.nome).toBe('Casa');
    expect(useMapaStore.getState().arquivo).toBe('C:/m/Casa.mapa.json');
    expect(pendente()).toBe(false);
    expect(avisos()).toEqual([
      expect.objectContaining({ tipo: 'erro', texto: '2 imagens não foram encontradas: barril.png, mesa.png' }),
    ]);
    expect(jaAvisada('C:/m/a/barril.png')).toBe(true);
    expect(jaAvisada('C:/m/a/mesa.png')).toBe(true);
  });

  it('dados inválidos dão erro e não trocam o mapa aberto', async () => {
    const antes = presente();
    plataforma.lerProjeto.mockResolvedValue({ mapa: { nome: 'qualquer' }, faltando: [] });

    await abrirArquivo('C:/m/Mansao.mapa.json');

    expect(presente()).toBe(antes);
    expect(avisos()).toHaveLength(1);
    expect(avisos()[0]?.texto.startsWith('Não foi possível abrir Mansao.mapa.json.')).toBe(true);
  });

  it('erro de leitura no Rust dá erro e não troca o mapa aberto', async () => {
    const antes = presente();
    plataforma.lerProjeto.mockRejectedValue('Arquivo não encontrado: C:/m/Mansao.mapa.json');

    await abrirArquivo('C:/m/Mansao.mapa.json');

    expect(presente()).toBe(antes);
    expect(avisos()[0]?.texto).toBe(
      'Não foi possível abrir Mansao.mapa.json. Arquivo não encontrado: C:/m/Mansao.mapa.json',
    );
  });
});

describe('protegerAlteracoes', () => {
  const dialogo = () => useUiStore.getState().dialogo;

  it('sem alterações, executa na hora e não abre o aviso', () => {
    const acao = vi.fn();
    protegerAlteracoes(acao);
    expect(acao).toHaveBeenCalledOnce();
    expect(dialogo()).toBeNull();
  });

  it('com alterações, abre o aviso e não executa', () => {
    mexer();
    const acao = vi.fn();
    protegerAlteracoes(acao);
    expect(acao).not.toHaveBeenCalled();
    expect(dialogo()).toEqual({ tipo: 'alteracoesNaoSalvas', continuar: acao });
  });

  it('abrir um arquivo inválido com alterações pendentes não abre o aviso', async () => {
    mexer();
    plataforma.lerProjeto.mockResolvedValue({ mapa: { nome: 'qualquer' }, faltando: [] });
    await abrirArquivo('C:/m/Mansao.mapa.json');
    expect(dialogo()).toBeNull();
  });

  it('abrir um arquivo válido com alterações pendentes só troca o mapa ao continuar', async () => {
    mexer();
    const antes = presente();
    plataforma.lerProjeto.mockResolvedValue({ mapa: { ...mapaDeExemplo(), nome: 'Casa' }, faltando: [] });

    await abrirArquivo('C:/m/Casa.mapa.json');
    expect(presente()).toBe(antes);

    const aviso = dialogo();
    if (aviso?.tipo !== 'alteracoesNaoSalvas') throw new Error('o aviso deveria estar aberto');
    aviso.continuar();
    expect(presente()?.nome).toBe('Casa');
  });
});

describe('Meus mapas', () => {
  it('salvar põe o mapa em Meus mapas', async () => {
    plataforma.escolherOndeSalvar.mockResolvedValue('C:/m/Mansao.mapa.json');
    await salvar();
    expect(meusMapas()).toEqual([{ caminho: 'C:/m/Mansao.mapa.json', nome: 'Mansão' }]);
  });

  it('abrir põe o mapa em Meus mapas', async () => {
    plataforma.lerProjeto.mockResolvedValue({ mapa: { ...mapaDeExemplo(), nome: 'Casa' }, faltando: [] });
    await abrirArquivo('C:/m/Casa.mapa.json');
    expect(meusMapas()).toEqual([{ caminho: 'C:/m/Casa.mapa.json', nome: 'Casa' }]);
  });

  it('falha ao salvar não põe nada em Meus mapas', async () => {
    plataforma.escolherOndeSalvar.mockResolvedValue('C:/m/Mansao.mapa.json');
    plataforma.salvarProjeto.mockRejectedValue('disco cheio');
    await salvar();
    expect(meusMapas()).toEqual([]);
  });
});

describe('Salvar como por cima de outro mapa', () => {
  it('nome sem .mapa.json que já existe pergunta antes; recusar não grava', async () => {
    plataforma.escolherOndeSalvar.mockResolvedValue('C:/m/Casa.json');
    plataforma.existeArquivo.mockResolvedValue(true);
    plataforma.confirmarSubstituir.mockResolvedValue(false);

    expect(await salvar()).toBe(false);

    expect(plataforma.existeArquivo).toHaveBeenCalledWith('C:/m/Casa.mapa.json');
    expect(plataforma.confirmarSubstituir).toHaveBeenCalledWith('Casa.mapa.json');
    expect(plataforma.salvarProjeto).not.toHaveBeenCalled();
  });

  it('aceitar substitui', async () => {
    plataforma.escolherOndeSalvar.mockResolvedValue('C:/m/Casa');
    plataforma.existeArquivo.mockResolvedValue(true);
    plataforma.confirmarSubstituir.mockResolvedValue(true);

    expect(await salvar()).toBe(true);
    expect(plataforma.salvarProjeto).toHaveBeenCalledWith('C:/m/Casa.mapa.json', presente(), expect.any(Object));
  });

  it('nome que já termina em .mapa.json não pergunta de novo (o Windows já perguntou)', async () => {
    plataforma.escolherOndeSalvar.mockResolvedValue('C:/m/Casa.mapa.json');
    plataforma.existeArquivo.mockResolvedValue(true);

    expect(await salvar()).toBe(true);
    expect(plataforma.confirmarSubstituir).not.toHaveBeenCalled();
  });
});
