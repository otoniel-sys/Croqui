import { create } from 'zustand';

export type Aviso = { id: number; tipo: 'sucesso' | 'erro'; texto: string };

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
