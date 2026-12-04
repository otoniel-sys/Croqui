/** Arrastar uma imagem da biblioteca para o mapa (arrastar e soltar do HTML). */
import { z } from 'zod';

/** Tipo próprio, para o canvas não aceitar texto ou arquivos arrastados de fora. */
export const TIPO_ARRASTE = 'application/x-croqui-imagem';

const esquemaArraste = z.object({
  arquivo: z.string().min(1),
  larguraPx: z.number().positive(),
  alturaPx: z.number().positive(),
  // Mapas abrem o Novo mapa com um clique; só tokens e props vão para o mapa arrastando.
  categoria: z.enum(['tokens', 'props']),
  etiquetas: z.array(z.string()),
});

export type ArrasteImagem = z.infer<typeof esquemaArraste>;

export function escreverArraste(dados: DataTransfer, imagem: ArrasteImagem): void {
  dados.setData(TIPO_ARRASTE, JSON.stringify(imagem));
  dados.effectAllowed = 'copy';
}

/** A imagem arrastada, ou `null` se o arraste não veio da biblioteca. */
export function lerArraste(dados: DataTransfer): ArrasteImagem | null {
  const texto = dados.getData(TIPO_ARRASTE);
  if (!texto) return null;
  try {
    const resultado = esquemaArraste.safeParse(JSON.parse(texto));
    return resultado.success ? resultado.data : null;
  } catch {
    return null;
  }
}
