import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mapaDeExemplo } from '../model/mapaDeExemplo';
import { moverObjetos } from '../model/operacoes';
import { jaAvisada } from '../editor/imagensAvisadas';
import { useAvisoStore } from '../store/avisoStore';
import { temAlteracoes, useMapaStore } from '../store/mapaStore';

const plataforma = vi.hoisted(() => ({
  salvarProjeto: vi.fn(),
  lerProjeto: vi.fn(),
  escolherArquivoParaAbrir: vi.fn(),
  escolherOndeSalvar: vi.fn(),
}));
vi.mock('../platform/projeto', () => plataforma);

const { abrirArquivo, salvar } = await import('./acoes');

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
  useMapaStore.getState().abrirMapa(mapaDeExemplo());
  plataforma.salvarProjeto.mockResolvedValue({ faltando: [] });
});

describe('salvar', () => {
  it('sem arquivo, pergunta onde salvar com o nome do mapa e grava com a extensão', async () => {
    plataforma.escolherOndeSalvar.mockResolvedValue('C:/m/Mansao');
    mexer();
    const mapa = presente();

    expect(await salvar()).toBe(true);

    expect(plataforma.escolherOndeSalvar).toHaveBeenCalledWith('Mansão.mapa.json');
    expect(plataforma.salvarProjeto).toHaveBeenCalledWith('C:/m/Mansao.mapa.json', mapa);
    expect(useMapaStore.getState().arquivo).toBe('C:/m/Mansao.mapa.json');
    expect(pendente()).toBe(false);
    expect(avisos()).toEqual([expect.objectContaining({ tipo: 'sucesso', texto: 'Mapa salvo em Mansao.mapa.json' })]);
  });

  it('com arquivo, grava direto, sem perguntar', async () => {
    useMapaStore.getState().abrirMapa(mapaDeExemplo(), 'C:/m/Casa.mapa.json');
    expect(await salvar()).toBe(true);
    expect(plataforma.escolherOndeSalvar).not.toHaveBeenCalled();
    expect(plataforma.salvarProjeto).toHaveBeenCalledWith('C:/m/Casa.mapa.json', presente());
  });

  it('cancelar a janela não grava nada', async () => {
    plataforma.escolherOndeSalvar.mockResolvedValue(null);
    expect(await salvar()).toBe(false);
    expect(plataforma.salvarProjeto).not.toHaveBeenCalled();
  });

  it('um segundo salvar enquanto o primeiro roda é ignorado', async () => {
    useMapaStore.getState().abrirMapa(mapaDeExemplo(), 'C:/m/Casa.mapa.json');
    const gravacao = adiada<{ faltando: string[] }>();
    plataforma.salvarProjeto.mockReturnValue(gravacao.promessa);

    const primeiro = salvar();
    expect(await salvar()).toBe(false);
    gravacao.resolver({ faltando: [] });

    expect(await primeiro).toBe(true);
    expect(plataforma.salvarProjeto).toHaveBeenCalledTimes(1);
  });

  it('mudança feita durante o salvamento continua pendente', async () => {
    useMapaStore.getState().abrirMapa(mapaDeExemplo(), 'C:/m/Casa.mapa.json');
    const gravacao = adiada<{ faltando: string[] }>();
    plataforma.salvarProjeto.mockReturnValue(gravacao.promessa);

    const salvando = salvar();
    mexer();
    gravacao.resolver({ faltando: [] });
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

  it('imagens faltando ao salvar dão um aviso a mais', async () => {
    useMapaStore.getState().abrirMapa(mapaDeExemplo(), 'C:/m/Casa.mapa.json');
    plataforma.salvarProjeto.mockResolvedValue({ faltando: ['C:/x/barril.png'] });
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
