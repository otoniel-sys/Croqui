/** Regras puras de Meus mapas: a lista dos mapas salvos ou abertos, do mais recente ao mais antigo. */
import type { MapaSalvo } from '../platform/biblioteca';
import { chaveDoCaminho, normalizar } from './itens';

const maisRecentePrimeiro = (a: MapaSalvo, b: MapaSalvo) => b.abertoEm - a.abertoEm;

/** Põe o mapa no topo. O mesmo arquivo (comparado como o Windows compara) não aparece duas vezes. */
export function registrarMapa(
  lista: readonly MapaSalvo[],
  mapa: { caminho: string; nome: string },
  agora: number,
): MapaSalvo[] {
  const chave = chaveDoCaminho(mapa.caminho);
  return [{ ...mapa, abertoEm: agora }, ...lista.filter((m) => chaveDoCaminho(m.caminho) !== chave)];
}

/** Tira o mapa da lista. O arquivo continua no PC. */
export function esquecerMapa(lista: readonly MapaSalvo[], caminho: string): MapaSalvo[] {
  const chave = chaveDoCaminho(caminho);
  return lista.filter((m) => chaveDoCaminho(m.caminho) !== chave);
}

/** Os mais recentes, para a tela inicial. */
export function recentes(lista: readonly MapaSalvo[], quantidade = 5): MapaSalvo[] {
  return [...lista].sort(maisRecentePrimeiro).slice(0, quantidade);
}

/** Busca no nome, sem acento, e filtro de favoritos. */
export function filtrarMapas(
  lista: readonly MapaSalvo[],
  busca: string,
  soFavoritos: boolean,
  favoritos: ReadonlySet<string>,
): MapaSalvo[] {
  const termo = normalizar(busca.trim());
  return lista
    .filter((m) => !soFavoritos || favoritos.has(m.caminho))
    .filter((m) => normalizar(m.nome).includes(termo))
    .sort(maisRecentePrimeiro);
}

/** `C:/Mapas/Campanha/Mansao.mapa.json` → `Campanha`. */
export function pastaDoMapa(caminho: string): string {
  const partes = caminho.split(/[\\/]/).filter(Boolean);
  return partes.at(-2) ?? '';
}
