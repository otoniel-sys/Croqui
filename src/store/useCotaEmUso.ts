import { conexaoDe, modeloEmUso } from '../ia/conexao';
import { grupoDaCota, nomeDaCota } from '../ia/cota';
import type { Provedor } from '../platform/ia';
import { useBibliotecaStore } from './bibliotecaStore';
import { useCotaStore, type EstadoCota } from './cotaStore';

export type CotaEmUso = { provedor: Provedor; grupo: string; nome: string; cota: EstadoCota | null };

/** Cota do provedor que lê o banco; `null` se ele usa a chave de API ou se nenhum foi escolhido. */
export function useCotaEmUso(): CotaEmUso | null {
  const ia = useBibliotecaStore((estado) => estado.ia);
  const cotas = useCotaStore((estado) => estado.cotas);
  const { provedor } = ia;
  if (!provedor || conexaoDe(ia, provedor) !== 'assinatura') return null;
  const grupo = grupoDaCota(provedor, modeloEmUso(ia, provedor));
  return { provedor, grupo, nome: nomeDaCota(grupo), cota: cotas[provedor] ?? null };
}
