import { create } from 'zustand';

/** Só o `erro` fica na tela até o usuário fechar. */
export type Aviso = { id: number; tipo: 'sucesso' | 'info' | 'aviso' | 'erro'; texto: string };

type AvisoStore = {
  avisos: Aviso[];
  avisar: (tipo: Aviso['tipo'], texto: string) => void;
  fechar: (id: number) => void;
};

let proximoId = 1;

export const useAvisoStore = create<AvisoStore>()((set) => ({
  avisos: [],
  avisar: (tipo, texto) =>
    set(({ avisos }) => ({ avisos: [...avisos, { id: proximoId++, tipo, texto }] })),
  fechar: (id) => set(({ avisos }) => ({ avisos: avisos.filter((aviso) => aviso.id !== id) })),
}));

/** O Rust devolve o erro como texto; o resto chega como `Error`. */
export function mensagemDe(erro: unknown): string {
  if (typeof erro === 'string') return erro;
  return erro instanceof Error ? erro.message : 'Erro desconhecido.';
}
