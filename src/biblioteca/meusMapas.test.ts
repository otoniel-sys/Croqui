import { describe, expect, it } from 'vitest';
import type { MapaSalvo } from '../platform/biblioteca';
import { esquecerMapa, filtrarMapas, pastaDoMapa, recentes, registrarMapa } from './meusMapas';

const mapa = (caminho: string, nome: string, abertoEm: number): MapaSalvo => ({ caminho, nome, abertoEm });

describe('registrarMapa', () => {
  it('põe o mapa novo no topo', () => {
    const lista = [mapa('C:/m/a.mapa.json', 'A', 1)];
    expect(registrarMapa(lista, { caminho: 'C:/m/b.mapa.json', nome: 'B' }, 2)).toEqual([
      mapa('C:/m/b.mapa.json', 'B', 2),
      mapa('C:/m/a.mapa.json', 'A', 1),
    ]);
  });

  it('o mesmo caminho, com outra caixa ou barra, não duplica e sobe para o topo', () => {
    const lista = [mapa('C:/m/b.mapa.json', 'B', 2), mapa('C:/m/a.mapa.json', 'A', 1)];
    expect(registrarMapa(lista, { caminho: 'c:\\M\\A.mapa.json', nome: 'A nova' }, 3)).toEqual([
      mapa('c:\\M\\A.mapa.json', 'A nova', 3),
      mapa('C:/m/b.mapa.json', 'B', 2),
    ]);
  });
});

describe('esquecerMapa', () => {
  it('tira o mapa da lista', () => {
    const lista = [mapa('C:/m/b.mapa.json', 'B', 2), mapa('C:/m/a.mapa.json', 'A', 1)];
    expect(esquecerMapa(lista, 'C:/m/a.mapa.json')).toEqual([mapa('C:/m/b.mapa.json', 'B', 2)]);
  });
});

describe('recentes', () => {
  it('devolve os 5 mais recentes, do mais novo para o mais antigo', () => {
    const lista = [1, 7, 3, 5, 2, 6, 4].map((n) => mapa(`C:/m/${n}.mapa.json`, `${n}`, n));
    expect(recentes(lista).map((m) => m.abertoEm)).toEqual([7, 6, 5, 4, 3]);
  });
});

describe('filtrarMapas', () => {
  const lista = [mapa('C:/m/porao.mapa.json', 'Porão', 2), mapa('C:/m/casa.mapa.json', 'Casa', 1)];

  it('busca no nome sem acento', () => {
    expect(filtrarMapas(lista, 'porao', false, new Set()).map((m) => m.nome)).toEqual(['Porão']);
  });

  it('só favoritos', () => {
    expect(filtrarMapas(lista, '', true, new Set(['C:/m/casa.mapa.json'])).map((m) => m.nome)).toEqual(['Casa']);
  });

  it('sem filtro, todos do mais recente para o mais antigo', () => {
    expect(filtrarMapas([...lista].reverse(), ' ', false, new Set()).map((m) => m.nome)).toEqual(['Porão', 'Casa']);
  });
});

describe('pastaDoMapa', () => {
  it('nome da pasta onde o mapa está', () => {
    expect(pastaDoMapa('C:/Mapas/Campanha/Mansao.mapa.json')).toBe('Campanha');
    expect(pastaDoMapa('C:\\Mapas\\Casa.mapa.json')).toBe('Mapas');
  });
});
