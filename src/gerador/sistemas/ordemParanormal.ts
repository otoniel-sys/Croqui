/**
 * Catálogo de Ordem Paranormal: só nomes e etiquetas, sem arte. A IA recebe os nomes para chamar as
 * peças do jeito que os tokens do usuário se chamam. Os nomes das criaturas saíram das pastas de
 * tokens do usuário em 2026-12-22, conferidos com ele no plano da Etapa 8.
 */
import type { CategoriaToken } from '../../model/esquema';
import { palavrasDoNome } from '../tokens';

export type EntradaCatalogo = { nome: string; categoria: CategoriaToken; etiquetas: string[] };

function entradas(categoria: CategoriaToken, extras: string[], nomes: string[]): EntradaCatalogo[] {
  return nomes.map((nome) => ({ nome, categoria, etiquetas: [...new Set([...palavrasDoNome(nome), ...extras])] }));
}

const criaturas = (elemento: string | null, nomes: string[]) =>
  entradas('criatura', elemento ? [elemento, 'criatura'] : ['criatura'], nomes);

export const CATALOGO_OP: readonly EntradaCatalogo[] = [
  ...criaturas('sangue', [
    'Zumbi de Sangue',
    'Zumbi de Sangue Bestial',
    'Zumbi de Sangue Fervente',
    'Aberração de Carne',
    'Aniquilação',
    'Carente',
    'Dama de Carne',
    'Diabo',
    'Kerberus',
    'Minotauro',
    'Mulher Afogada',
    'Titã de Sangue',
    'Enpap-X Transformado',
  ]),
  ...criaturas('morte', [
    'Aracnasita',
    'Carniçal Preto da Morte',
    'Ceifador Espiral',
    'Deus da Morte',
    'Enraizado',
    'Escutado',
    'Esqueleto de Lodo',
    'Marionete',
    'Múmia Xifópaga',
    'Nidere',
    'Sempiternal',
    'Succ',
    'Campeão de Morte',
  ]),
  ...criaturas('conhecimento', [
    'Bicho Papão',
    'Espreitador',
    'Estrangeiro',
    'Existido',
    'Lembrado',
    'Máscara do Desespero',
    'Ocioso',
    'Parasita de Culpa',
    'Silhueta',
    'Vulto',
  ]),
  ...criaturas('energia', [
    'Anfitrião',
    'Anomiático',
    'Anárquico',
    'Anárquico Descontrolado',
    'Ciborgue',
    'Infecticídio',
    'Perturbado de Energia',
    'Sukkalgir',
    'Telopsita com Espirais',
    'Viajante',
    'Zumbi Eletrizante',
    'Bestial Eletrizante',
  ]),
  ...criaturas('degolificada', [
    'Degolificada',
    'Degolificada Conturbada',
    'Degolificada Decrépita',
    'Degolificada Devorada',
    'Degolificada Gnóstica',
  ]),
  ...criaturas(null, ['Faminto', 'Mímico', 'Mímico Adormecido', 'Matuto', 'Armadura de S.B.', 'O Guarda', 'Observador']),
  ...entradas(
    'npc',
    ['npc'],
    [
      'Agente da Ordem',
      'Cultista',
      'Ocultista',
      'Combatente',
      'Especialista',
      'Policial',
      'Segurança',
      'Mercenário',
      'Civil',
      'Criança',
      'Mãe',
      'Cozinheiro',
      'Camareira',
      'Padre',
      'Médico',
    ],
  ),
  ...entradas(
    'item',
    ['item'],
    [
      'Chave',
      'Documento',
      'Livro',
      'Arma',
      'Kit médico',
      'Lanterna',
      'Componente ritualístico',
      'Item amaldiçoado',
      'Corpo',
    ],
  ),
];
