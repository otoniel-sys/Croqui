/** Imagens do disco. Só esta pasta (`src/platform`) conversa com o Tauri. */
import { convertFileSrc } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';

export const FORMATOS_IMAGEM = ['png', 'jpg', 'jpeg', 'webp'] as const;

/**
 * Abre a janela do Windows para escolher uma imagem. Devolve o caminho completo, ou `null` se o
 * usuário cancelar. O Tauri libera o arquivo escolhido para ser exibido.
 */
export async function escolherImagem(titulo: string): Promise<string | null> {
  const caminho = await open({
    title: titulo,
    multiple: false,
    directory: false,
    filters: [{ name: 'Imagens', extensions: [...FORMATOS_IMAGEM] }],
  });
  return typeof caminho === 'string' ? caminho : null;
}

const cache = new Map<string, Promise<HTMLImageElement>>();

/**
 * Carrega a imagem de um caminho do disco. Repetir o mesmo caminho reaproveita a carga anterior;
 * uma falha sai do cache para poder tentar de novo.
 */
export function carregarImagem(caminho: string): Promise<HTMLImageElement> {
  const guardada = cache.get(caminho);
  if (guardada) return guardada;

  const carga = new Promise<HTMLImageElement>((resolver, rejeitar) => {
    const imagem = new Image();
    // Sem isto, a Fase 2 não consegue gerar o PNG do mapa a partir do canvas.
    imagem.crossOrigin = 'anonymous';
    imagem.onload = () => resolver(imagem);
    imagem.onerror = () => rejeitar(new Error(`Não foi possível abrir a imagem ${caminho}`));
    imagem.src = convertFileSrc(caminho);
  });
  cache.set(caminho, carga);
  carga.catch(() => cache.delete(caminho));
  return carga;
}
