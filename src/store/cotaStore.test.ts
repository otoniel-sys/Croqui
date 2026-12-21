import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { JanelaCota } from '../platform/ia';

const ia = vi.hoisted(() => ({ cotaIa: vi.fn() }));
vi.mock('../platform/ia', async (original) => ({ ...(await original<typeof import('../platform/ia')>()), ...ia }));

const sessao = (usado: number): JanelaCota => ({ janela: 'sessao', usado, renova: null });
const semana = (usado: number): JanelaCota => ({ janela: 'semana', usado, renova: null });

async function novosStores() {
  vi.resetModules();
  const { useCotaStore } = await import('./cotaStore');
  const { useBibliotecaStore } = await import('./bibliotecaStore');
  const { useAvisoStore } = await import('./avisoStore');
  const avisos = () => useAvisoStore.getState().avisos.map(({ tipo, texto }) => [tipo, texto]);
  return { cota: useCotaStore, biblioteca: useBibliotecaStore, avisos };
}

beforeEach(() => {
  vi.clearAllMocks();
  ia.cotaIa.mockResolvedValue(null);
});

describe('avisos de cota', () => {
  it('65% informa uma vez só', async () => {
    const { cota, avisos } = await novosStores();
    cota.getState().receber('claude', [sessao(65)]);
    // O programa arredonda diferente em cada pergunta: voltar a 64,8 não é renovar.
    cota.getState().receber('claude', [sessao(64.8)]);
    cota.getState().receber('claude', [sessao(66)]);
    expect(avisos()).toEqual([['info', 'Você já usou 65% da sessão do Claude.']]);
  });

  it('pulando de 60 para 80, avisa só o de 75', async () => {
    const { cota, avisos } = await novosStores();
    cota.getState().receber('claude', [sessao(60)]);
    cota.getState().receber('claude', [sessao(80)]);
    expect(avisos()).toEqual([['aviso', 'Você já usou 80% da sessão do Claude.']]);
  });

  it('90% avisa e 100% fica na tela como erro', async () => {
    const { cota, avisos } = await novosStores();
    cota.getState().receber('claude', [sessao(91)]);
    cota.getState().receber('claude', [sessao(100)]);
    expect(avisos().map(([tipo]) => tipo)).toEqual(['aviso', 'erro']);
  });

  it('depois de renovar, avisa de novo', async () => {
    const { cota, avisos } = await novosStores();
    for (const usado of [80, 5, 65]) cota.getState().receber('claude', [sessao(usado)]);
    expect(avisos().map(([tipo]) => tipo)).toEqual(['aviso', 'info']);
  });

  it('sessão e semana avisam separadas', async () => {
    const { cota, avisos } = await novosStores();
    cota.getState().receber('claude', [sessao(66), semana(10)]);
    cota.getState().receber('claude', [sessao(67), semana(65)]);
    expect(avisos().map(([, texto]) => texto)).toEqual([
      'Você já usou 66% da sessão do Claude.',
      'Você já usou 65% da semana do Claude.',
    ]);
  });
});

describe('atualizar', () => {
  it('guarda a cota do modelo em uso', async () => {
    const { cota } = await novosStores();
    ia.cotaIa.mockResolvedValue([sessao(20), semana(30)]);
    expect(await cota.getState().atualizar('claude')).toEqual([sessao(20), semana(30)]);
    expect(ia.cotaIa).toHaveBeenCalledWith('claude', 'opus');
    expect(cota.getState().cotas.claude).toMatchObject({ janelas: [sessao(20), semana(30)], buscando: false });
  });

  it('sem resposta, a cota fica indisponível, e não em 0%', async () => {
    const { cota, avisos } = await novosStores();
    expect(await cota.getState().atualizar('claude')).toBeNull();
    expect(cota.getState().cotas.claude).toMatchObject({ janelas: null, buscando: false });
    ia.cotaIa.mockRejectedValue(new Error('fora do app'));
    expect(await cota.getState().atualizar('claude')).toBeNull();
    expect(cota.getState().cotas.claude).toMatchObject({ janelas: null, buscando: false });
    expect(avisos()).toEqual([]);
  });

  it('duas chamadas juntas fazem uma consulta só', async () => {
    const { cota } = await novosStores();
    await Promise.all([cota.getState().atualizar('claude'), cota.getState().atualizar('claude')]);
    expect(ia.cotaIa).toHaveBeenCalledTimes(1);
    await cota.getState().atualizar('claude');
    expect(ia.cotaIa).toHaveBeenCalledTimes(2);
  });

  it('o Claude pelo Antigravity tem outra cota, outro nome e avisos próprios', async () => {
    const { cota, biblioteca, avisos } = await novosStores();
    ia.cotaIa.mockResolvedValue([sessao(66)]);
    await cota.getState().atualizar('gemini');
    biblioteca.setState({
      ia: { provedor: 'gemini', modelos: {}, modelosAssinatura: { gemini: 'claude-sonnet-5-5-medium' } },
    });
    await cota.getState().atualizar('gemini');
    expect(ia.cotaIa).toHaveBeenLastCalledWith('gemini', 'claude-sonnet-5-5-medium');
    expect(avisos().map(([, texto]) => texto)).toEqual([
      'Você já usou 66% da sessão do Gemini.',
      'Você já usou 66% da sessão do Claude pelo Antigravity.',
    ]);
  });

  it('resposta da cota antiga, que chega depois da troca de modelo, é descartada', async () => {
    const { cota, biblioteca } = await novosStores();
    let responder: (janelas: JanelaCota[]) => void = () => {};
    ia.cotaIa.mockReturnValueOnce(new Promise((resolve) => (responder = resolve)));
    const antiga = cota.getState().atualizar('gemini');
    biblioteca.setState({
      ia: { provedor: 'gemini', modelos: {}, modelosAssinatura: { gemini: 'claude-sonnet-5-5-medium' } },
    });
    ia.cotaIa.mockResolvedValueOnce([sessao(3)]);
    await cota.getState().atualizar('gemini');
    responder([sessao(80)]);
    await antiga;
    expect(cota.getState().cotas.gemini?.janelas).toEqual([sessao(3)]);
  });
});
