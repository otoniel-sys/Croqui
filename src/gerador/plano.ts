/**
 * O pedido à IA para gerar um mapa e a conferência do plano que ela devolve. Uma chamada de texto,
 * sem imagem: a IA vê só um resumo das leituras (sem a ocupação, que é a parte grande) e escolhe o
 * local e as peças. Posicionar e escolher imagens fica com o código.
 */
import { z } from 'zod';
import { normalizar } from '../biblioteca/itens';
import type { Local } from '../biblioteca/locais';
import { CATEGORIAS_TOKEN } from '../model/esquema';
import type { Conexao, PedidoIa, Provedor } from '../platform/ia';
import { resumirErros } from '../projeto/arquivo';
import { caminhoLegivel, leituraDoLocal, limparEsquema, type LeituraMapa } from './leitura';
import type { TokenDoPlano } from './montar';
import { CATALOGO_OP } from './sistemas/ordemParanormal';
import { catalogoParaIa } from './tokens';

export type Candidato = { codigo: string; local: Local; leitura: LeituraMapa };
export const MAX_CANDIDATOS = 40;
const MAX_POR_TOKEN = 10;
const MAX_TOKENS = 40;
const MAX_POR_PROP = 10;
const MAX_PROPS = 30;
const MAX_TAMANHO_PROP = 6;
const NOME_PADRAO = 'Mapa gerado';
/** Palavras de 3 letras ou mais que não dizem nada sobre o lugar. */
const SEM_SENTIDO = new Set(['com', 'uma', 'uns', 'dos', 'das', 'nos', 'nas', 'que', 'para', 'por', 'sem', 'num', 'numa', 'mas', 'tem']);

const esquemaRespostaPlano = z.strictObject({
  nome: z.string(),
  locais: z.array(z.string()),
  lado: z.enum(['leste', 'sul']),
  tokens: z.array(
    z.strictObject({
      nome: z.string(),
      categoria: z.enum(CATEGORIAS_TOKEN),
      quantidade: z.int(),
      tamanho: z.int(),
      descricao: z.string(),
      onde: z.string(),
      etiquetas: z.array(z.string()),
    }),
  ),
  props: z.array(
    z.strictObject({
      nome: z.string(),
      quantidade: z.int(),
      tamanho: z.int(),
      piso: z.boolean(),
      onde: z.string(),
      etiquetas: z.array(z.string()),
    }),
  ),
});

/** JSON Schema da resposta, aceito pelo modo estrito dos três provedores. */
export const ESQUEMA_PLANO_JSON: unknown = limparEsquema(z.toJSONSchema(esquemaRespostaPlano));

export const INSTRUCOES_PLANO = `Você monta cenas de RPG de terror investigativo (Ordem Paranormal) para um programa que põe peças num battlemap. Você recebe o pedido do mestre, os locais do banco dele e um catálogo de nomes. Responda só com o JSON pedido.
- nome: nome curto do mapa, em português.
- locais: o código (L1, L2…) do local que mais combina com o pedido. Dois códigos só se o pedido falar de dois lugares ligados (térreo e porão, casa e quintal).
- lado: onde fica o segundo local em relação ao primeiro, leste ou sul. Com um local só, use leste.
- tokens: as peças da cena. Use os nomes do catálogo quando servirem; senão, um nome curto em português. Não crie jogadores, a menos que o pedido peça.
  - categoria: jogador, npc, criatura ou item.
  - quantidade: quantas peças iguais, de 1 a 10.
  - tamanho: 1, 2 ou 3 quadrados de lado; só criaturas grandes passam de 1.
  - descricao: uma ou duas frases para o mestre, sem atributos nem ficha.
  - onde: o nome de um cômodo do local escolhido, como está na lista, ou "qualquer".
  - etiquetas: até 6 palavras em português, minúsculas, sem acento, para achar a imagem (zumbi, sangue, cultista…).
- props: objetos postos no chão do battlemap, escolhidos pelo vocabulário de props. O battlemap já tem a mobília desenhada: prefira o que dá clima à cena (sangue, símbolos, velas, corpos, papéis, itens) e só ponha móveis se o pedido pedir.
  - nome: curto, com pelo menos uma palavra do vocabulário (Pentagrama, Mancha de sangue, Vela).
  - quantidade: de 1 a 10.
  - tamanho: o lado maior em quadrados, de 1 a 6 (vela 1, corpo 2, círculo ritual 3).
  - piso: true se dá para pisar em cima (sangue, tapete, círculo, papéis); false se é obstáculo (mesa, caixão, estátua).
  - onde: o nome de um cômodo do local escolhido, como está na lista, ou "qualquer".
  - etiquetas: até 6 palavras do vocabulário, minúsculas, sem acento.`;

function palavrasDaDescricao(descricao: string): string[] {
  return [
    ...new Set(
      normalizar(descricao)
        .split(/[^\p{L}\p{N}]+/u)
        .filter((palavra) => palavra.length >= 3 && !SEM_SENTIDO.has(palavra)),
    ),
  ];
}

/** Os locais lidos que mais combinam com a descrição, no máximo 40, com os códigos L1, L2… */
export function escolherCandidatos(
  descricao: string,
  locais: Local[],
  leituras: Record<string, LeituraMapa>,
): Candidato[] {
  const palavras = palavrasDaDescricao(descricao);
  const comNota = locais.flatMap((local) => {
    const leitura = leituraDoLocal(local, leituras);
    if (!leitura) return [];
    const texto = normalizar([local.nome, leitura.descricao, ...leitura.comodos.map((c) => c.nome)].join(' '));
    const nota = palavras.filter(
      (palavra) => leitura.etiquetas.some((etiqueta) => etiqueta.startsWith(palavra)) || texto.includes(palavra),
    ).length;
    return [{ local, leitura, nota }];
  });
  return comNota
    .sort((a, b) => b.nota - a.nota || a.local.nome.localeCompare(b.local.nome, 'pt'))
    .slice(0, MAX_CANDIDATOS)
    .map(({ local, leitura }, i) => ({ codigo: `L${i + 1}`, local, leitura }));
}

const listaOuNenhum = (itens: string[]) => (itens.length > 0 ? itens.join(', ') : 'nenhum');

/** Uma linha por local, sem a ocupação. */
export function resumoDoCandidato({ codigo, local, leitura }: Candidato): string {
  return [
    codigo,
    local.nome,
    `${leitura.grade.colunas}x${leitura.grade.linhas}`,
    leitura.descricao,
    `etiquetas: ${listaOuNenhum(leitura.etiquetas)}`,
    `comodos: ${listaOuNenhum(leitura.comodos.map((c) => c.nome))}`,
    `passagens: ${listaOuNenhum(leitura.passagens)}`,
  ].join(' | ');
}

export type OpcoesPlano = { povoar: boolean; decorar: boolean };

/** `vocabulario`: o de `vocabularioDeProps`; vazio quando não há props no banco. */
export function montarPedidoPlano(
  descricao: string,
  opcoes: OpcoesPlano,
  candidatos: Candidato[],
  vocabulario: string,
  provedor: Provedor,
  modelo: string,
  conexao: Conexao,
): PedidoIa {
  const partes = [
    `Pedido do mestre: ${descricao.trim()}`,
    `Locais:\n${candidatos.map(resumoDoCandidato).join('\n')}`,
    `Catálogo:\n${catalogoParaIa(CATALOGO_OP)}`,
  ];
  if (!opcoes.povoar) partes.push('Não povoe: devolva tokens como lista vazia.');
  if (!opcoes.decorar) partes.push('Não decore: devolva props como lista vazia.');
  else if (vocabulario.trim() === '') partes.push('Sem props no banco: devolva props como lista vazia.');
  else partes.push(`Props do banco:\n${vocabulario}`);
  return {
    provedor,
    conexao,
    modelo,
    instrucoes: INSTRUCOES_PLANO,
    texto: partes.join('\n\n'),
    imagem: null,
    esquema: ESQUEMA_PLANO_JSON,
  };
}

export type TokenPlanejado = TokenDoPlano & { etiquetas: string[] };
/** `tamanho`: o lado maior em quadrados. `piso`: dá para pôr token em cima. */
export type PropDoPlano = {
  nome: string;
  quantidade: number;
  tamanho: number;
  piso: boolean;
  onde: string;
  etiquetas: string[];
};
export type PlanoConferido = {
  nome: string;
  leituras: [LeituraMapa] | [LeituraMapa, LeituraMapa];
  lado: 'leste' | 'sul';
  tokens: TokenPlanejado[];
  props: PropDoPlano[];
  avisos: string[];
};

const limitar = (valor: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(valor)));

/**
 * Cada peça com nome, com a quantidade entre 1 e `porPeca` e o total até `total`. `cortou` diz se
 * alguma quantidade foi reduzida pelo total.
 */
function limitarQuantidades<T extends { nome: string; quantidade: number }>(
  pecas: T[],
  porPeca: number,
  total: number,
): { pecas: T[]; cortou: boolean } {
  const aceitas: T[] = [];
  let soma = 0;
  let cortou = false;
  for (const peca of pecas) {
    const nome = peca.nome.trim();
    if (nome === '') continue;
    const pedida = limitar(peca.quantidade, 1, porPeca);
    const quantidade = Math.min(pedida, total - soma);
    if (quantidade < pedida) cortou = true;
    if (quantidade <= 0) break;
    soma += quantidade;
    aceitas.push({ ...peca, nome, quantidade });
  }
  return { pecas: aceitas, cortou };
}

export function lerRespostaPlano(
  texto: string,
  candidatos: Candidato[],
  opcoes: OpcoesPlano,
): { plano: PlanoConferido } | { erro: string } {
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    return { erro: 'A IA não devolveu um JSON válido.' };
  }
  const resultado = esquemaRespostaPlano.safeParse(dados);
  if (!resultado.success) {
    const erros = resultado.error.issues.map((issue) => `${caminhoLegivel(issue.path)}: ${issue.message}`);
    return { erro: `A resposta da IA não tem o formato esperado: ${resumirErros(erros)}` };
  }
  const resposta = resultado.data;
  const avisos: string[] = [];

  const porCodigo = new Map(candidatos.map((c) => [c.codigo, c]));
  const escolhidos: Candidato[] = [];
  for (const bruto of resposta.locais) {
    const codigo = bruto.trim().toUpperCase();
    const candidato = porCodigo.get(codigo);
    if (!candidato) avisos.push(`A IA citou um local que não existe (${bruto.trim()}).`);
    else if (!escolhidos.includes(candidato)) escolhidos.push(candidato);
  }
  const [primeiro, segundo] = escolhidos;
  if (!primeiro) return { erro: 'A IA não escolheu nenhum local do banco.' };
  if (escolhidos.length > 2) avisos.push('A IA escolheu mais de dois locais; usei os dois primeiros.');

  const tokens: TokenPlanejado[] = [];
  if (opcoes.povoar) {
    const { pecas, cortou } = limitarQuantidades(resposta.tokens, MAX_POR_TOKEN, MAX_TOKENS);
    for (const token of pecas) {
      tokens.push({
        nome: token.nome,
        categoria: token.categoria,
        quantidade: token.quantidade,
        tamanho: limitar(token.tamanho, 1, 3) as 1 | 2 | 3,
        descricao: token.descricao.trim(),
        onde: token.onde.trim(),
        etiquetas: token.etiquetas,
      });
    }
    if (cortou) avisos.push(`A IA pediu mais de ${MAX_TOKENS} tokens; usei os ${MAX_TOKENS} primeiros.`);
  }

  const props: PropDoPlano[] = [];
  if (opcoes.decorar) {
    const { pecas, cortou } = limitarQuantidades(resposta.props, MAX_POR_PROP, MAX_PROPS);
    for (const prop of pecas) {
      props.push({
        nome: prop.nome,
        quantidade: prop.quantidade,
        tamanho: limitar(prop.tamanho, 1, MAX_TAMANHO_PROP),
        piso: prop.piso,
        onde: prop.onde.trim(),
        etiquetas: prop.etiquetas,
      });
    }
    if (cortou) avisos.push(`A IA pediu mais de ${MAX_PROPS} props; usei os ${MAX_PROPS} primeiros.`);
  }

  return {
    plano: {
      nome: resposta.nome.trim() || NOME_PADRAO,
      leituras: segundo ? [primeiro.leitura, segundo.leitura] : [primeiro.leitura],
      lado: resposta.lado,
      tokens,
      props,
      avisos,
    },
  };
}
