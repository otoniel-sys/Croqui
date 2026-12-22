import { describe, expect, it } from 'vitest';
import { criarItens, type ItemBiblioteca } from '../biblioteca/itens';
import { agruparLocais, type Local } from '../biblioteca/locais';
import {
  ESQUEMA_RESPOSTA_JSON,
  esquemaLeitura,
  gradeDoLocal,
  leituraDoLocal,
  lerRespostaLeitura,
  montarPedidoLeitura,
} from './leitura';

const B = 'C:/Croqui/mapas/battlemaps';
const EXTRAS = {
  provedor: 'claude' as const,
  modelo: 'claude-opus-5-5',
  conexao: 'assinatura' as const,
  agora: 1_700_000_000_000,
};

function item(caminho: string, larguraPx: number, alturaPx: number): ItemBiblioteca {
  const [criado] = criarItens({ caminho: B, categoria: 'mapas' }, [{ caminho, larguraPx, alturaPx }]);
  if (!criado) throw new Error('item não criado');
  return criado;
}

/** Local de 4 colunas × 3 linhas, com a grade no nome da pasta. */
function localPequeno(): Local {
  const [local] = agruparLocais([
    item(`${B}/Cabana 4x3/G_Cabana_Noite.jpg`, 560, 420),
    item(`${B}/Cabana 4x3/Cabana_Dia.jpg`, 560, 420),
  ]);
  if (!local) throw new Error('local não criado');
  return local;
}

function resposta(mudar: Record<string, unknown> = {}): string {
  return JSON.stringify({
    descricao: 'Uma cabana pequena na floresta.',
    etiquetas: ['interior', 'floresta'],
    comodos: [{ nome: 'Sala', x: 0, y: 0, w: 4, h: 3 }],
    ocupacao: ['#..#', '....', '#..#'],
    passagens: ['sul'],
    ...mudar,
  });
}

function leituraDe(texto: string) {
  const r = lerRespostaLeitura(texto, localPequeno(), EXTRAS);
  if ('erro' in r) throw new Error(r.erro);
  return r.leitura;
}

function erroDe(texto: string): string {
  const r = lerRespostaLeitura(texto, localPequeno(), EXTRAS);
  if (!('erro' in r)) throw new Error('esperava erro');
  return r.erro;
}

describe('lerRespostaLeitura', () => {
  it('resposta certa vira leitura com o id do local e a grade', () => {
    const local = localPequeno();
    const leitura = leituraDe(resposta());
    expect(leitura.id).toBe(local.id);
    expect(leitura.arquivo).toBe(local.representante.caminho);
    expect(leitura.arquivo).toMatch(/Cabana_Dia\.jpg$/);
    expect(leitura.larguraPx).toBe(560);
    expect(leitura.alturaPx).toBe(420);
    expect(leitura.grade).toEqual({ colunas: 4, linhas: 3, origem: 'nome' });
    expect(leitura.provedor).toBe('claude');
    expect(leitura.modelo).toBe('claude-opus-5-5');
    expect(leitura.conexao).toBe('assinatura');
    expect(leitura.lidoEm).toBe(EXTRAS.agora);
    expect(leitura.avisos).toEqual([]);
    expect(leitura.ocupacao).toEqual(['#..#', '....', '#..#']);
    expect(esquemaLeitura.safeParse(leitura).success).toBe(true);
  });

  it('JSON inválido vira erro', () => {
    expect(erroDe('{"descricao": ')).toBe('A IA não devolveu um JSON válido.');
  });

  it('campo faltando vira erro com o nome do campo', () => {
    const semOcupacao = JSON.parse(resposta()) as Record<string, unknown>;
    delete semOcupacao.ocupacao;
    const erro = erroDe(JSON.stringify(semOcupacao));
    expect(erro).toMatch(/^A resposta da IA não tem o formato esperado: /);
    expect(erro).toContain('ocupacao');
  });

  it('uma linha a menos é completada com parede e avisa', () => {
    const leitura = leituraDe(resposta({ ocupacao: ['#..#', '....'] }));
    expect(leitura.ocupacao).toEqual(['#..#', '....', '####']);
    expect(leitura.avisos).toContain('Ocupação ajustada ao tamanho da grade.');
  });

  it('coluna a mais é cortada', () => {
    const leitura = leituraDe(resposta({ ocupacao: ['#..#.', '.....', '#..#.'] }));
    expect(leitura.ocupacao).toEqual(['#..#', '....', '#..#']);
    expect(leitura.avisos).toContain('Ocupação ajustada ao tamanho da grade.');
  });

  it('linha curta é completada com parede', () => {
    const leitura = leituraDe(resposta({ ocupacao: ['#..', '....', '#..#'] }));
    expect(leitura.ocupacao[0]).toBe('#..#');
  });

  it('três linhas a menos vira erro', () => {
    const grande = agruparLocais([item(`${B}/Salão 4x6/Salao.jpg`, 560, 840)])[0]!;
    const r = lerRespostaLeitura(resposta({ ocupacao: ['....', '....', '....'] }), grande, EXTRAS);
    expect(r).toEqual({ erro: 'A ocupação veio com 3 linhas de 4 caracteres; o mapa tem 6 × 4.' });
  });

  it('uma linha muito curta vira erro, mesmo com as outras certas', () => {
    const largo = agruparLocais([item(`${B}/Galpão 14x3/Galpao.jpg`, 1960, 420)])[0]!;
    const ocupacao = ['..............', '....', '..............'];
    const r = lerRespostaLeitura(resposta({ ocupacao }), largo, EXTRAS);
    expect(r).toEqual({ erro: 'A ocupação veio com 3 linhas de 4 a 14 caracteres; o mapa tem 3 × 14.' });
  });

  it('caractere estranho vira parede e avisa', () => {
    const leitura = leituraDe(resposta({ ocupacao: ['#..X', '. ..', '#..#'] }));
    expect(leitura.ocupacao).toEqual(['#..#', '.#..', '#..#']);
    expect(leitura.avisos).toEqual(['Caracteres estranhos na ocupação viraram parede.']);
  });

  it('tudo parede vira erro', () => {
    expect(erroDe(resposta({ ocupacao: ['####', '####', '####'] }))).toBe('A IA marcou o mapa inteiro como parede.');
  });

  it('cômodo saindo da grade é cortado e cômodo fora some', () => {
    const leitura = leituraDe(
      resposta({
        comodos: [
          { nome: 'Sala', x: 2, y: -1, w: 5, h: 3 },
          { nome: 'Fora', x: 4, y: 0, w: 2, h: 2 },
          { nome: 'Vazio', x: 1, y: 1, w: 0, h: 2 },
        ],
      }),
    );
    expect(leitura.comodos).toEqual([{ nome: 'Sala', x: 2, y: 0, w: 2, h: 2 }]);
  });

  it('etiquetas ficam sem acento, sem repetidas e no máximo 12', () => {
    const muitas = ['Porão', ' porao ', 'Sombrio', ...Array.from({ length: 14 }, (_, i) => `e${i}`)];
    const leitura = leituraDe(resposta({ etiquetas: muitas, passagens: ['sul', 'sul', 'leste'] }));
    expect(leitura.etiquetas).toHaveLength(12);
    expect(leitura.etiquetas.slice(0, 3)).toEqual(['porao', 'sombrio', 'e0']);
    expect(leitura.passagens).toEqual(['sul', 'leste']);
  });
});

describe('ESQUEMA_RESPOSTA_JSON', () => {
  it('ESQUEMA_RESPOSTA_JSON não tem additionalProperties liberado', () => {
    const objetos: Record<string, unknown>[] = [];
    const visitar = (no: unknown) => {
      if (Array.isArray(no)) return no.forEach(visitar);
      if (typeof no !== 'object' || no === null) return;
      const obj = no as Record<string, unknown>;
      if (obj.type === 'object') objetos.push(obj);
      Object.values(obj).forEach(visitar);
    };
    visitar(ESQUEMA_RESPOSTA_JSON);
    expect(objetos).toHaveLength(2);
    for (const obj of objetos) {
      expect(obj.additionalProperties).toBe(false);
      expect([...(obj.required as string[])].sort()).toEqual(Object.keys(obj.properties as object).sort());
    }
    const texto = JSON.stringify(ESQUEMA_RESPOSTA_JSON);
    expect(texto).not.toContain('$schema');
    expect(texto).not.toMatch(/"(minimum|maximum|minLength|maxLength|format|pattern)"/);
  });
});

describe('montarPedidoLeitura', () => {
  it('montarPedidoLeitura usa o representante e diz linhas e colunas no texto', () => {
    const local = localPequeno();
    const pedido = montarPedidoLeitura(local, 'gemini', 'gemini-x-pro', 'assinatura');
    expect(pedido.provedor).toBe('gemini');
    expect(pedido.modelo).toBe('gemini-x-pro');
    expect(pedido.conexao).toBe('assinatura');
    expect(pedido.imagem).toEqual({ caminho: local.representante.caminho, colunas: 4, linhas: 3 });
    expect(pedido.texto).toBe(
      'Este mapa tem 4 colunas e 3 linhas. A ocupacao precisa ter exatamente 3 linhas de 4 caracteres.',
    );
    expect(pedido.esquema).toBe(ESQUEMA_RESPOSTA_JSON);
    expect(pedido.instrucoes).toMatch(/^Você lê battlemaps de RPG/);
  });

  it('gradeDoLocal usa a pasta quando o arquivo não diz o tamanho', () => {
    expect(gradeDoLocal(localPequeno())).toEqual({ colunas: 4, linhas: 3, origem: 'nome' });
  });
});

describe('esquemaLeitura', () => {
  it('leitura feita antes da assinatura continua válida', () => {
    const leitura = leituraDe(resposta()) as Record<string, unknown>;
    delete leitura.conexao;
    expect(esquemaLeitura.safeParse(leitura).success).toBe(true);
  });

  it('esquemaLeitura recusa leitura antiga sem id', () => {
    const leitura = leituraDe(resposta()) as Record<string, unknown>;
    delete leitura.id;
    expect(esquemaLeitura.safeParse(leitura).success).toBe(false);
  });

  it('guarda quando a ocupação foi revista; as antigas não têm', () => {
    const leitura = leituraDe(resposta());
    expect(esquemaLeitura.safeParse(leitura).success).toBe(true);
    expect(esquemaLeitura.parse({ ...leitura, revisadoEm: 5 }).revisadoEm).toBe(5);
    expect(esquemaLeitura.safeParse({ ...leitura, revisadoEm: 'ontem' }).success).toBe(false);
  });
});

describe('grade guardada na leitura', () => {
  it('não leva o aviso de tamanho recusado, que o esquema fechado não aceita', () => {
    const [local] = agruparLocais([item(`${B}/Porão 13x26/porao.jpg`, 1500, 1800)]);
    if (!local) throw new Error('local não criado');
    const r = lerRespostaLeitura(
      JSON.stringify({ descricao: 'Porão.', etiquetas: [], comodos: [], ocupacao: Array(18).fill('.'.repeat(15)), passagens: [] }),
      local,
      EXTRAS,
    );
    if ('erro' in r) throw new Error(r.erro);
    expect(gradeDoLocal(local).nomeRecusado).toEqual({ colunas: 13, linhas: 26 });
    expect(r.leitura.grade).toEqual({ colunas: 15, linhas: 18, origem: 'pixels' });
    expect(esquemaLeitura.safeParse(r.leitura).success).toBe(true);
  });
});

describe('leituraDoLocal', () => {
  const lida = () => leituraDe(resposta());

  it('acha pela id do local', () => {
    const local = localPequeno();
    expect(leituraDoLocal(local, { [local.id]: lida() })).toEqual(lida());
  });

  it('pela id não vale se o arquivo lido sumiu da pasta', () => {
    const local = localPequeno();
    const sumiu = { ...lida(), id: local.id, arquivo: `${B}/Cabana 4x3/Renomeado.jpg` };
    expect(leituraDoLocal(local, { [local.id]: sumiu })).toBeNull();
  });

  it('sem a id, acha a leitura do mesmo arquivo com a mesma grade', () => {
    const local = localPequeno();
    const antiga = { ...lida(), id: 'id-antiga', arquivo: local.representante.caminho.toUpperCase() };
    expect(leituraDoLocal(local, { 'id-antiga': antiga })).toBe(antiga);
  });

  it('mesmo arquivo com outra grade não vale: a pasta mudou de tamanho', () => {
    const local = localPequeno();
    const antiga = { ...lida(), id: 'id-antiga', grade: { colunas: 8, linhas: 6, origem: 'nome' as const } };
    expect(leituraDoLocal(local, { 'id-antiga': antiga })).toBeNull();
  });

  it('nenhuma leitura do local', () => {
    expect(leituraDoLocal(localPequeno(), {})).toBeNull();
  });
});
