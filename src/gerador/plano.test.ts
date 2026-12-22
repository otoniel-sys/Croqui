import { describe, expect, it } from 'vitest';
import { criarItens } from '../biblioteca/itens';
import { agruparLocais, type Local } from '../biblioteca/locais';
import type { LeituraMapa } from './leitura';
import {
  ESQUEMA_PLANO_JSON,
  MAX_CANDIDATOS,
  escolherCandidatos,
  lerRespostaPlano,
  montarPedidoPlano,
  resumoDoCandidato,
  type Candidato,
} from './plano';

const B = 'C:/Croqui/mapas/battlemaps';

function locais(...pastas: string[]): Local[] {
  return agruparLocais(
    criarItens(
      { caminho: B, categoria: 'mapas' },
      pastas.map((pasta) => ({ caminho: `${B}/${pasta} 4x3/mapa.jpg`, larguraPx: 560, alturaPx: 420 })),
    ),
  );
}

function leituraDe(local: Local, mudar: Partial<LeituraMapa> = {}): LeituraMapa {
  return {
    id: local.id,
    arquivo: local.representante.caminho,
    larguraPx: 560,
    alturaPx: 420,
    grade: { colunas: 4, linhas: 3, origem: 'nome' },
    descricao: 'Um lugar.',
    etiquetas: ['interior'],
    comodos: [{ nome: 'Sala', x: 0, y: 0, w: 4, h: 3 }],
    ocupacao: ['#..#', '....', '#..#'],
    passagens: ['sul'],
    provedor: 'claude',
    modelo: 'opus',
    lidoEm: 0,
    avisos: [],
    ...mudar,
  };
}

function candidatosDe(n: number): Candidato[] {
  const lista = locais(...Array.from({ length: n }, (_, i) => `Local ${String(i).padStart(2, '0')}`));
  return escolherCandidatos('', lista, Object.fromEntries(lista.map((local) => [local.id, leituraDe(local)])));
}

function resposta(mudar: Record<string, unknown> = {}): string {
  return JSON.stringify({
    nome: 'Porão do ritual',
    locais: ['L1'],
    lado: 'leste',
    tokens: [
      {
        nome: 'Zumbi de Sangue',
        categoria: 'criatura',
        quantidade: 3,
        tamanho: 1,
        descricao: 'Famintos.',
        onde: 'Sala',
        etiquetas: ['zumbi', 'sangue'],
      },
    ],
    ...mudar,
  });
}

describe('escolherCandidatos', () => {
  it('põe primeiro o que combina com a descrição e só usa locais lidos que ainda estão na biblioteca', () => {
    const [cripta, igreja, porao, semLeitura] = locais('Cripta', 'Igreja', 'Porão', 'Vazio');
    const leituras = {
      [cripta!.id]: leituraDe(cripta!),
      [igreja!.id]: leituraDe(igreja!, { etiquetas: ['igreja'] }),
      [porao!.id]: leituraDe(porao!, { etiquetas: ['porao', 'ritual'] }),
      'C:/sumiu': leituraDe(cripta!, { id: 'C:/sumiu', arquivo: 'C:/sumiu/mapa.jpg' }),
    };
    const candidatos = escolherCandidatos('Porão com um ritual', [cripta!, igreja!, porao!, semLeitura!], leituras);
    expect(candidatos.map((c) => c.local.nome)).toEqual(['Porão 4x3', 'Cripta 4x3', 'Igreja 4x3']);
    expect(candidatos.map((c) => c.codigo)).toEqual(['L1', 'L2', 'L3']);
  });

  it('nunca passa de 40', () => {
    expect(candidatosDe(45)).toHaveLength(MAX_CANDIDATOS);
  });
});

describe('montarPedidoPlano', () => {
  it('vai sem imagem e sem a ocupação, com o resumo de cada local e o catálogo', () => {
    const candidatos = candidatosDe(2);
    const pedido = montarPedidoPlano('porão', true, candidatos, 'claude', 'sonnet', 'assinatura');
    expect(pedido.imagem).toBeNull();
    expect(pedido.modelo).toBe('sonnet');
    expect(pedido.texto).toContain('porão');
    expect(pedido.texto).toContain(resumoDoCandidato(candidatos[0]!));
    expect(pedido.texto).toContain('Criaturas: Zumbi de Sangue');
    expect(pedido.texto).not.toContain('#..#');
    expect(pedido.texto).not.toContain('Não povoe');
  });

  it('sem povoar, pede tokens vazio', () => {
    expect(montarPedidoPlano('x', false, candidatosDe(1), 'claude', 'sonnet', 'api').texto).toContain(
      'Não povoe: devolva tokens como lista vazia.',
    );
  });

  it('o resumo tem código, nome, grade, descrição, etiquetas, cômodos e passagens', () => {
    expect(resumoDoCandidato(candidatosDe(1)[0]!)).toBe(
      'L1 | Local 00 4x3 | 4x3 | Um lugar. | etiquetas: interior | comodos: Sala | passagens: sul',
    );
  });

  it('o esquema não tem campos que o modo estrito recusa', () => {
    const texto = JSON.stringify(ESQUEMA_PLANO_JSON);
    expect(texto).not.toContain('"minimum"');
    expect(texto).not.toContain('"maximum"');
    expect(texto).not.toContain('$schema');
  });
});

describe('lerRespostaPlano', () => {
  const candidatos = candidatosDe(3);
  const plano = (texto: string, povoar = true) => {
    const r = lerRespostaPlano(texto, candidatos, povoar);
    if ('erro' in r) throw new Error(r.erro);
    return r.plano;
  };

  it('resposta certa vira plano com a leitura escolhida', () => {
    const p = plano(resposta());
    expect(p.nome).toBe('Porão do ritual');
    expect(p.leituras).toEqual([candidatos[0]!.leitura]);
    expect(p.tokens).toEqual([
      {
        nome: 'Zumbi de Sangue',
        categoria: 'criatura',
        quantidade: 3,
        tamanho: 1,
        descricao: 'Famintos.',
        onde: 'Sala',
        etiquetas: ['zumbi', 'sangue'],
      },
    ]);
    expect(p.avisos).toEqual([]);
  });

  it('JSON quebrado ou fora do formato vira erro', () => {
    expect(lerRespostaPlano('{', candidatos, true)).toEqual({ erro: 'A IA não devolveu um JSON válido.' });
    expect(lerRespostaPlano(JSON.stringify({ nome: 'x' }), candidatos, true)).toHaveProperty('erro');
  });

  it('código que não existe é descartado; nenhum válido é erro', () => {
    const p = plano(resposta({ locais: ['L9', 'l2'] }));
    expect(p.leituras).toEqual([candidatos[1]!.leitura]);
    expect(p.avisos).toEqual(['A IA citou um local que não existe (L9).']);
    expect(lerRespostaPlano(resposta({ locais: ['L9'] }), candidatos, true)).toEqual({
      erro: 'A IA não escolheu nenhum local do banco.',
    });
  });

  it('mais de dois locais: os dois primeiros', () => {
    const p = plano(resposta({ locais: ['L1', 'L2', 'L3'], lado: 'sul' }));
    expect(p.leituras).toHaveLength(2);
    expect(p.lado).toBe('sul');
    expect(p.avisos).toEqual(['A IA escolheu mais de dois locais; usei os dois primeiros.']);
  });

  it('quantidade e tamanho ficam dentro dos limites, e no máximo 40 tokens', () => {
    const token = JSON.parse(resposta()).tokens[0];
    expect(plano(resposta({ tokens: [{ ...token, quantidade: 50, tamanho: 7 }] })).tokens[0]).toMatchObject({
      quantidade: 10,
      tamanho: 3,
    });
    expect(plano(resposta({ tokens: [{ ...token, quantidade: 0, tamanho: 0 }] })).tokens[0]).toMatchObject({
      quantidade: 1,
      tamanho: 1,
    });
    const muitos = plano(resposta({ tokens: Array.from({ length: 5 }, () => ({ ...token, quantidade: 9 })) }));
    expect(muitos.tokens.reduce((soma, t) => soma + t.quantidade, 0)).toBe(40);
    expect(muitos.avisos).toEqual(['A IA pediu mais de 40 tokens; usei os 40 primeiros.']);
  });

  it('token sem nome sai; sem povoar, nenhum token', () => {
    const token = JSON.parse(resposta()).tokens[0];
    expect(plano(resposta({ tokens: [{ ...token, nome: '  ' }] })).tokens).toEqual([]);
    expect(plano(resposta(), false).tokens).toEqual([]);
  });
});
