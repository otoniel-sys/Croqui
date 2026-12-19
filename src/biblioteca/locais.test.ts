import { describe, expect, it } from 'vitest';
import { criarItens, type ItemBiblioteca } from './itens';
import { agruparLocais, andarDoArquivo, pastaDoLocal, temGrade } from './locais';

const B = 'C:/Croqui/mapas/battlemaps';

function item(caminho: string, larguraPx: number, alturaPx: number, pasta = B): ItemBiblioteca {
  const [criado] = criarItens({ caminho: pasta, categoria: 'mapas' }, [{ caminho, larguraPx, alturaPx }]);
  if (!criado) throw new Error("item não criado");
  return criado;
}

describe('agruparLocais', () => {
  it('variações de dia, noite e sangue viram um local só', () => {
    const locais = agruparLocais([
      item(`${B}/Estrada Tranquila/AP_Estrada_Dia.jpg`, 3000, 4200),
      item(`${B}/Estrada Tranquila/AP_Estrada_NoiteChuva.jpg`, 3000, 4200),
      item(`${B}/Estrada Tranquila/G_AP_Estrada_Dia_Sangue.jpg`, 3000, 4200),
    ]);
    expect(locais).toHaveLength(1);
    expect(locais[0]!.nome).toBe('Estrada Tranquila');
    expect(locais[0]!.representante.caminho).toMatch(/AP_Estrada_Dia\.jpg$/);
    expect(locais[0]!.larguraPx).toBe(3000);
    expect(locais[0]!.variacoes.map((v) => v.rotulo).sort()).toEqual(['Dia', 'Dia Sangue', 'NoiteChuva']);
    expect(locais[0]!.variacoes.find((v) => v.rotulo === 'Dia Sangue')?.comGrade).toBe(true);
  });

  it('o mesmo mapa em outra resolução fica no mesmo local', () => {
    const locais = agruparLocais([
      item(`${B}/Base da Ordem 36x22/Base_da_Ordem_base.png`, 9083, 5654),
      item(`${B}/Base da Ordem 36x22/GL_BaseOrdem_Outono.jpg`, 8000, 4980),
    ]);
    expect(locais).toHaveLength(1);
  });

  it('andares viram locais diferentes', () => {
    const locais = agruparLocais([
      item(`${B}/Casa Destruída - Base Ocultista 22x23/GL_CasaDestruída_1A_Chuva_PA.jpg`, 5713, 6000),
      item(`${B}/Casa Destruída - Base Ocultista 22x23/GL_CasaDestruída_2A_Chuva_PF.jpg`, 5713, 6000),
    ]);
    expect(locais.map((l) => l.nome)).toEqual([
      'Casa Destruída - Base Ocultista 22x23 1A',
      'Casa Destruída - Base Ocultista 22x23 2A',
    ]);
  });

  it('Térreo e 1 Andar também são andares', () => {
    const locais = agruparLocais([
      item(`${B}/Mansão do Caos/Mansão do Caos - 1 Andar.png`, 8460, 4959),
      item(`${B}/Mansão do Caos/Mansão do Caos - Térreo.png`, 8466, 4959),
    ]);
    expect(locais.map((l) => l.nome)).toEqual(['Mansão do Caos 1 Andar', 'Mansão do Caos Térreo']);
    expect(locais[0]!.id).not.toBe(locais[1]!.id);
  });

  it('proporções diferentes na mesma pasta viram locais diferentes, com nome desempatado', () => {
    const locais = agruparLocais([
      item(`${B}/Acampamento de Verão - Casas/AP_Enfermaria.jpg`, 3384, 2053),
      item(`${B}/Acampamento de Verão - Casas/AP_Quarto_Tutores.jpg`, 1947, 2519),
      item(`${B}/Acampamento de Verão - Casas/AP_Quartos_Acampamento_2.jpg`, 1122, 1388),
    ]);
    expect(locais.map((l) => l.nome)).toEqual([
      'Acampamento de Verão - Casas — AP_Enfermaria',
      'Acampamento de Verão - Casas — AP_Quarto_Tutores',
      'Acampamento de Verão - Casas — AP_Quartos_Acampamento_2',
    ]);
    expect(new Set(locais.map((l) => l.id)).size).toBe(3);
  });

  it('arquivo solto na pasta importada usa o nome dela', () => {
    const raiz = `${B}/Igreja 13x26`;
    const [local] = agruparLocais([item(`${raiz}/igreja_base_luzes.jpg`, 2993, 6000, raiz)]);
    expect(local!.nome).toBe('Igreja 13x26');
    expect(local!.variacoes[0]!.rotulo).toBe('Padrão');
  });

  it('só com versões com grade, uma delas é o representante', () => {
    const [local] = agruparLocais([
      item(`${B}/O Buraco/G_Buraco_Noite.jpg`, 6000, 6000),
      item(`${B}/O Buraco/G_Buraco_Dia.jpg`, 6000, 6000),
    ]);
    expect(local!.representante.caminho).toMatch(/G_Buraco_Dia\.jpg$/);
  });

  it('o id não muda com a caixa de letras da pasta raiz', () => {
    const a = agruparLocais([item(`${B}/Cemitério/AP_Cemiterio_Noite.jpg`, 4500, 3009)]);
    const raiz = 'c:/croqui/mapas/battlemaps';
    const b = agruparLocais([item(`${raiz}/Cemitério/AP_Cemiterio_Noite.jpg`, 4500, 3009, raiz)]);
    expect(a[0]!.id).toBe(b[0]!.id);
  });

  it('uma variação nova não muda o id do local', () => {
    const um = agruparLocais([item(`${B}/Praia/Praia_Dia.jpg`, 4500, 3000)]);
    const dois = agruparLocais([
      item(`${B}/Praia/Praia_Dia.jpg`, 4500, 3000),
      item(`${B}/Praia/Praia_Noite.jpg`, 4500, 3000),
    ]);
    expect(dois[0]!.id).toBe(um[0]!.id);
  });

  it('nada na biblioteca, nenhum local', () => {
    expect(agruparLocais([])).toEqual([]);
  });
});

describe('pastaDoLocal', () => {
  it('é a pasta do arquivo dentro da pasta importada, com a caixa original', () => {
    expect(pastaDoLocal(`${B}/Rio da Peste/RioDaPeste_Ninho.jpg`, 'c:/croqui/mapas/battlemaps')).toBe('Rio da Peste');
    expect(pastaDoLocal('C:\\Croqui\\mapas\\battlemaps\\Museu\\Andar\\museu.jpg', B)).toBe('Museu/Andar');
  });
});

describe('andarDoArquivo', () => {
  it('reconhece 1A, 1 Andar, Térreo e Porão', () => {
    expect(andarDoArquivo('GL_CasaDestruída_1A_Chuva_PA.jpg')).toBe('1A');
    expect(andarDoArquivo('C:/x/Mansão do Caos - 1 Andar.png')).toBe('1 Andar');
    expect(andarDoArquivo('Mansão do Caos - Térreo.png')).toBe('Térreo');
    expect(andarDoArquivo('G_Porao_Igreja_SemArmario.jpg')).toBe('Porao');
  });

  it('sem andar no nome, null', () => {
    expect(andarDoArquivo('AP_Estrada_Dia.jpg')).toBeNull();
    expect(andarDoArquivo('Casa_Area.jpg')).toBeNull();
    expect(andarDoArquivo('AP_Quartos_Acampamento_2.jpg')).toBeNull();
  });
});

describe('temGrade', () => {
  it('G_ tem grade e GL_ não', () => {
    expect(temGrade(`${B}/Praia/G_Praia_Dia.jpg`)).toBe(true);
    expect(temGrade(`${B}/Praia/g_praia_dia.jpg`)).toBe(true);
    expect(temGrade(`${B}/Base da Ordem 36x22/GL_BaseOrdem_Outono.jpg`)).toBe(false);
  });
});
