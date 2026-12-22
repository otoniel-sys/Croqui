import { describe, expect, it } from 'vitest';
import { criarItens, normalizar, type ItemBiblioteca } from '../biblioteca/itens';
import { CATALOGO_OP } from './sistemas/ordemParanormal';
import { catalogoParaIa, escolherImagens, palavrasDoNome } from './tokens';

const T = 'C:/t';

function itens(...caminhos: string[]): ItemBiblioteca[] {
  return criarItens(
    { caminho: T, categoria: 'tokens' },
    caminhos.map((caminho) => ({ caminho: `${T}/${caminho}`, larguraPx: 256, alturaPx: 256 })),
  );
}

const nomes = (lista: ItemBiblioteca[]) => lista.map((item) => item.nome);
const SEM_FAVORITOS: ReadonlySet<string> = new Set();

describe('palavrasDoNome', () => {
  it('tira números, emoji, o que está entre parênteses ou chaves e palavras sem sentido', () => {
    expect(palavrasDoNome('004. (🎲) Zumbi Eletrizante {Lupi}')).toEqual(['zumbi', 'eletrizante']);
    expect(palavrasDoNome('Carniçal Preto da Morte')).toEqual(['carnical', 'preto', 'morte']);
  });
});

describe('escolherImagens', () => {
  const banco = itens(
    'Criaturas/Sangue/Zumbi de Sangue.png',
    'Criaturas/Sangue/Zumbi de Sangue Bestial.png',
    'Criaturas/Sangue/Carente.png',
    ...Array.from({ length: 9 }, (_, i) => `Criaturas/JipeX/Variantes/004. (${i + 1}) Zumbi Eletrizante.png`),
    'Pessoas/Cultista.png',
  );

  it('precisa de uma palavra do nome pedido no nome do arquivo: a pasta sozinha não basta', () => {
    const escolhidas = escolherImagens({ nome: 'Zumbi de Sangue', etiquetas: ['sangue'] }, banco, SEM_FAVORITOS);
    expect(nomes(escolhidas)).toEqual(['Zumbi de Sangue']);
    expect(nomes(escolherImagens({ nome: 'Aberração', etiquetas: ['sangue'] }, banco, SEM_FAVORITOS))).toEqual([]);
  });

  it('devolve as variações empatadas', () => {
    const escolhidas = escolherImagens({ nome: 'Zumbi Eletrizante', etiquetas: [] }, banco, SEM_FAVORITOS);
    expect(escolhidas).toHaveLength(9);
    expect(escolhidas.every((item) => item.nome.endsWith('Zumbi Eletrizante'))).toBe(true);
  });

  it('com empate, a favorita vence', () => {
    const variacoes = banco.filter((item) => item.nome.endsWith('Zumbi Eletrizante'));
    const favorita = variacoes[3]!;
    const escolhidas = escolherImagens({ nome: 'Zumbi Eletrizante', etiquetas: [] }, banco, new Set([favorita.caminho]));
    expect(escolhidas).toEqual([favorita]);
  });

  it('as etiquetas do pedido desempatam, e depois o nome com menos palavras', () => {
    expect(nomes(escolherImagens({ nome: 'Zumbi', etiquetas: ['sangue'] }, banco, SEM_FAVORITOS))).toEqual([
      'Zumbi de Sangue',
    ]);
  });

  it('nada parecido: nenhuma imagem', () => {
    expect(escolherImagens({ nome: 'Policial', etiquetas: ['policia'] }, banco, SEM_FAVORITOS)).toEqual([]);
  });
});

describe('catálogo de Ordem Paranormal', () => {
  it('vira três linhas para a IA', () => {
    const linhas = catalogoParaIa(CATALOGO_OP).split('\n');
    expect(linhas).toHaveLength(3);
    expect(linhas[0]).toMatch(/^Criaturas: Zumbi de Sangue, /);
    expect(linhas[1]).toMatch(/^NPCs: Agente da Ordem, /);
    expect(linhas[2]).toMatch(/^Itens: Chave, /);
  });

  it('não repete nome', () => {
    const normalizados = CATALOGO_OP.map((entrada) => normalizar(entrada.nome));
    expect(new Set(normalizados).size).toBe(normalizados.length);
  });

  it('as criaturas levam o elemento nas etiquetas', () => {
    expect(CATALOGO_OP.find((entrada) => entrada.nome === 'Vulto')?.etiquetas).toContain('conhecimento');
  });
});
