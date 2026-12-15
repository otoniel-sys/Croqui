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

/**
 * O que veio num arraste. `ausente`: não veio da biblioteca (ignorar). `invalido`: veio com o tipo
 * do Croqui, mas os dados não batem; é erro de programação entre a biblioteca e o canvas.
 */
export type LeituraArraste =
  | { tipo: 'ausente' }
  | { tipo: 'invalido'; motivo: unknown }
  | { tipo: 'ok'; imagem: ArrasteImagem };

export function escreverArraste(dados: DataTransfer, imagem: ArrasteImagem): void {
  dados.setData(TIPO_ARRASTE, JSON.stringify(imagem));
  dados.effectAllowed = 'copy';
}

export function lerArraste(dados: DataTransfer): LeituraArraste {
  const texto = dados.getData(TIPO_ARRASTE);
  if (!texto) return { tipo: 'ausente' };
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch (erro) {
    return { tipo: 'invalido', motivo: erro };
  }
  const resultado = esquemaArraste.safeParse(json);
  return resultado.success ? { tipo: 'ok', imagem: resultado.data } : { tipo: 'invalido', motivo: resultado.error };
}
