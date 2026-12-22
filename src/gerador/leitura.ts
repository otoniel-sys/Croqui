/**
 * Leitura de um local do banco pela IA: o pedido (instruções, texto e esquema da resposta) e a
 * conferência do que a IA devolveu. A resposta nunca é usada sem passar pelo zod; uma ocupação com
 * contagem um pouco errada é corrigida com aviso, e uma muito errada vira erro.
 */
import { z } from 'zod';
import { chaveDoCaminho, normalizar } from '../biblioteca/itens';
import type { Local } from '../biblioteca/locais';
import { sugerirGrade, type SugestaoGrade } from '../model/sugerirGrade';
import type { Conexao, PedidoIa, Provedor } from '../platform/ia';
import { resumirErros } from '../projeto/arquivo';

export const esquemaRespostaLeitura = z.strictObject({
  descricao: z.string(),
  etiquetas: z.array(z.string()),
  comodos: z.array(z.strictObject({ nome: z.string(), x: z.int(), y: z.int(), w: z.int(), h: z.int() })),
  ocupacao: z.array(z.string()),
  passagens: z.array(z.enum(['norte', 'sul', 'leste', 'oeste'])),
});

/** Campos que o modo estrito de algum provedor recusa. Os limites de `z.int()` entram aqui. */
const CAMPOS_RECUSADOS = new Set(['$schema', 'minimum', 'maximum', 'minLength', 'maxLength', 'format', 'pattern']);

export function limparEsquema(no: unknown): unknown {
  if (Array.isArray(no)) return no.map(limparEsquema);
  if (typeof no !== 'object' || no === null) return no;
  return Object.fromEntries(
    Object.entries(no)
      .filter(([chave]) => !CAMPOS_RECUSADOS.has(chave))
      .map(([chave, valor]) => [chave, limparEsquema(valor)]),
  );
}

/** JSON Schema da resposta, aceito pelo modo estrito dos três provedores (sem min/max, sem formatos). */
export const ESQUEMA_RESPOSTA_JSON: unknown = limparEsquema(z.toJSONSchema(esquemaRespostaLeitura));

export const esquemaLeitura = esquemaRespostaLeitura.extend({
  id: z.string(),
  arquivo: z.string(),
  larguraPx: z.int(),
  alturaPx: z.int(),
  grade: z.strictObject({ colunas: z.int(), linhas: z.int(), origem: z.enum(['nome', 'pixels', 'estimativa']) }),
  provedor: z.enum(['claude', 'gemini', 'openai']),
  modelo: z.string(),
  /** As leituras feitas antes da assinatura não têm. */
  conexao: z.enum(['assinatura', 'api']).optional(),
  lidoEm: z.int(),
  avisos: z.array(z.string()),
  /** Quando o usuário corrigiu a ocupação em Rever leitura. As leituras não revistas não têm. */
  revisadoEm: z.int().optional(),
});
export type LeituraMapa = z.infer<typeof esquemaLeitura>;

export const INSTRUCOES_LEITURA = `Você lê battlemaps de RPG vistos de cima para um programa que posiciona peças. A imagem tem uma grade magenta desenhada por cima; os números na margem de cima são as colunas e os da esquerda são as linhas, começando em 0 no canto superior esquerdo. Responda só com o JSON pedido.
- descricao: uma ou duas frases em português sobre o lugar.
- etiquetas: até 12 palavras em português, minúsculas, sem acento (interior, exterior, porao, igreja, floresta, sombrio, ritual, sangue...).
- comodos: cada ambiente com nome curto em português e o retângulo que ele ocupa, em quadrados da grade: x e y do canto superior esquerdo, w de largura e h de altura.
- ocupacao: uma linha de texto para cada linha da grade, de cima para baixo, com um caractere por coluna: "." onde uma peça pode ficar (chão livre, tapete, grama) e "#" onde não pode (parede, móvel grande, árvore, água funda, fora do mapa).
- passagens: os lados da imagem por onde o lugar continua (estrada, corredor ou porta saindo pela borda).`;

/** Diferença de linhas ou colunas que ainda se corrige com aviso. */
const FOLGA_DA_OCUPACAO = 2;
const MAX_ETIQUETAS = 12;

export function gradeDoLocal(local: Local): SugestaoGrade {
  const { representante } = local;
  return sugerirGrade(representante.larguraPx, representante.alturaPx, representante.caminho);
}

/**
 * Leitura do local: pela id ou, se a id mudou (outro arquivo de outra proporção entrou na pasta), a
 * leitura do mesmo arquivo com a mesma grade. Grade diferente quer dizer que a pasta mudou de tamanho
 * no nome, e o local precisa ser lido de novo. O arquivo lido precisa continuar no local: renomeado ou
 * apagado, o fundo do mapa gerado não abriria.
 */
export function leituraDoLocal(local: Local, leituras: Record<string, LeituraMapa>): LeituraMapa | null {
  const arquivos = new Set(local.variacoes.map((variacao) => chaveDoCaminho(variacao.item.caminho)));
  const pelaId = leituras[local.id];
  if (pelaId && arquivos.has(chaveDoCaminho(pelaId.arquivo))) return pelaId;
  const { colunas, linhas } = gradeDoLocal(local);
  return (
    Object.values(leituras).find(
      (leitura) =>
        arquivos.has(chaveDoCaminho(leitura.arquivo)) && leitura.grade.colunas === colunas && leitura.grade.linhas === linhas,
    ) ?? null
  );
}

export function montarPedidoLeitura(local: Local, provedor: Provedor, modelo: string, conexao: Conexao): PedidoIa {
  const { colunas, linhas } = gradeDoLocal(local);
  return {
    provedor,
    conexao,
    modelo,
    instrucoes: INSTRUCOES_LEITURA,
    texto: `Este mapa tem ${colunas} colunas e ${linhas} linhas. A ocupacao precisa ter exatamente ${linhas} linhas de ${colunas} caracteres.`,
    imagem: { caminho: local.representante.caminho, colunas, linhas },
    esquema: ESQUEMA_RESPOSTA_JSON,
  };
}

export function caminhoLegivel(caminho: readonly PropertyKey[]): string {
  if (caminho.length === 0) return 'resposta';
  return caminho
    .map((parte, i) => (typeof parte === 'number' ? `[${parte}]` : `${i > 0 ? '.' : ''}${String(parte)}`))
    .join('');
}

/** Ocupação no tamanho da grade, só com `.` e `#`; ou o erro, se estiver longe demais. */
function conferirOcupacao(
  ocupacao: string[],
  colunas: number,
  linhas: number,
): { linhas: string[]; avisos: string[] } | { erro: string } {
  // Toda linha conta: uma só muito curta viraria uma faixa inteira de parede.
  const tamanhos = ocupacao.map((linha) => linha.length);
  const menor = tamanhos.length > 0 ? Math.min(...tamanhos) : 0;
  const maior = tamanhos.length > 0 ? Math.max(...tamanhos) : 0;
  const longe = (valor: number, certo: number) => Math.abs(valor - certo) > FOLGA_DA_OCUPACAO;
  if (longe(ocupacao.length, linhas) || longe(menor, colunas) || longe(maior, colunas)) {
    const faixa = menor === maior ? `${maior}` : `${menor} a ${maior}`;
    return {
      erro: `A ocupação veio com ${ocupacao.length} linhas de ${faixa} caracteres; o mapa tem ${linhas} × ${colunas}.`,
    };
  }
  const avisos: string[] = [];
  const foraDoTamanho = ocupacao.length !== linhas || ocupacao.some((linha) => linha.length !== colunas);
  if (foraDoTamanho) avisos.push('Ocupação ajustada ao tamanho da grade.');
  const ajustada = Array.from({ length: linhas }, (_, i) => (ocupacao[i] ?? '').slice(0, colunas).padEnd(colunas, '#'));
  if (ajustada.some((linha) => /[^.#]/.test(linha))) avisos.push('Caracteres estranhos na ocupação viraram parede.');
  const limpa = ajustada.map((linha) => linha.replace(/[^.]/g, '#'));
  if (!limpa.some((linha) => linha.includes('.'))) return { erro: 'A IA marcou o mapa inteiro como parede.' };
  return { linhas: limpa, avisos };
}

type Comodo = LeituraMapa['comodos'][number];

/** Corta o cômodo para dentro da grade; `null` se não sobrar nada dele. */
function comodoNaGrade(comodo: Comodo, colunas: number, linhas: number): Comodo | null {
  const x = Math.max(0, comodo.x);
  const y = Math.max(0, comodo.y);
  const w = Math.min(colunas, comodo.x + comodo.w) - x;
  const h = Math.min(linhas, comodo.y + comodo.h) - y;
  return w > 0 && h > 0 ? { nome: comodo.nome, x, y, w, h } : null;
}

export function lerRespostaLeitura(
  texto: string,
  local: Local,
  extras: { provedor: Provedor; modelo: string; conexao: Conexao; agora: number },
): { leitura: LeituraMapa } | { erro: string } {
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    return { erro: 'A IA não devolveu um JSON válido.' };
  }
  const resultado = esquemaRespostaLeitura.safeParse(dados);
  if (!resultado.success) {
    const erros = resultado.error.issues.map((issue) => `${caminhoLegivel(issue.path)}: ${issue.message}`);
    return { erro: `A resposta da IA não tem o formato esperado: ${resumirErros(erros)}` };
  }
  const resposta = resultado.data;
  const grade = gradeDoLocal(local);
  const ocupacao = conferirOcupacao(resposta.ocupacao, grade.colunas, grade.linhas);
  if ('erro' in ocupacao) return ocupacao;

  const comodos = resposta.comodos.flatMap((comodo) => comodoNaGrade(comodo, grade.colunas, grade.linhas) ?? []);
  const etiquetas = [...new Set(resposta.etiquetas.map((etiqueta) => normalizar(etiqueta).trim()))]
    .filter((etiqueta) => etiqueta !== '')
    .slice(0, MAX_ETIQUETAS);
  const { representante } = local;
  return {
    leitura: {
      descricao: resposta.descricao,
      etiquetas,
      comodos,
      ocupacao: ocupacao.linhas,
      passagens: [...new Set(resposta.passagens)],
      id: local.id,
      arquivo: representante.caminho,
      larguraPx: representante.larguraPx,
      alturaPx: representante.alturaPx,
      grade: { colunas: grade.colunas, linhas: grade.linhas, origem: grade.origem },
      provedor: extras.provedor,
      modelo: extras.modelo,
      conexao: extras.conexao,
      lidoEm: extras.agora,
      avisos: ocupacao.avisos,
    },
  };
}
