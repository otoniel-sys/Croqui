/** Biblioteca: pastas do usuário, miniaturas e configuração, pelo lado Rust. */
import { convertFileSrc, invoke, isTauri } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import type { Conexao, Provedor } from './ia';

export type Categoria = 'mapas' | 'tokens' | 'props';
export type ImagemDaPasta = { caminho: string; larguraPx: number; alturaPx: number };
export type PastaBiblioteca = { caminho: string; categoria: Categoria };
/** Um mapa de Meus mapas. `abertoEm`: última vez que foi salvo ou aberto, em milissegundos. */
export type MapaSalvo = { caminho: string; nome: string; abertoEm: number };
export type ConfigIa = {
  /** Quem lê o banco. */
  provedor: Provedor | null;
  /** Modelo da API de cada provedor. */
  modelos: Partial<Record<Provedor, string>>;
  /** Só de quem já escolheu; ver `conexaoDe`. */
  conexoes?: Partial<Record<Provedor, Conexao>>;
  modelosAssinatura?: Partial<Record<Provedor, string>>;
  /** Modelo da assinatura para gerar mapas; sem escolha, um mais leve que o da leitura. */
  modelosGerar?: Partial<Record<Provedor, string>>;
};
export type ConfigBiblioteca = {
  versao: number;
  pastas: PastaBiblioteca[];
  /** Caminhos das imagens e dos mapas favoritos. */
  favoritos: string[];
  mapas: MapaSalvo[];
  ia: ConfigIa;
};
/** Configurações antigas não têm `mapas` (antes de Meus mapas) nem `ia` (antes da Etapa 7). */
export type ConfigLida = Omit<ConfigBiblioteca, 'mapas' | 'ia'> & { mapas?: MapaSalvo[]; ia?: ConfigIa };

const CONFIG_VAZIA: ConfigBiblioteca = { versao: 1, pastas: [], favoritos: [], mapas: [], ia: { provedor: null, modelos: {} } };

/** Fora do app (no navegador, durante o desenvolvimento) não há Rust para chamar. */
export function dentroDoApp(): boolean {
  return isTauri();
}

/** Abre a janela do Windows para escolher uma pasta. `null` se o usuário cancelar. */
export async function escolherPasta(titulo: string): Promise<string | null> {
  const caminho = await open({ title: titulo, directory: true, multiple: false });
  return typeof caminho === 'string' ? caminho.replaceAll('\\', '/') : null;
}

/** Imagens da pasta e das subpastas, com tamanho em pixels. */
export function listarImagens(pasta: string): Promise<ImagemDaPasta[]> {
  return invoke<ImagemDaPasta[]>('listar_imagens', { pasta });
}

const miniaturas = new Map<string, Promise<string>>();

/** Endereço da miniatura (256 px), pronto para `<img src>`. Uma falha pode ser tentada de novo. */
export function enderecoMiniatura(caminho: string): Promise<string> {
  const guardada = miniaturas.get(caminho);
  if (guardada) return guardada;
  const pedido = invoke<string>('miniatura', { caminho }).then((arquivo) => convertFileSrc(arquivo));
  miniaturas.set(caminho, pedido);
  pedido.catch(() => miniaturas.delete(caminho));
  return pedido;
}

/** Esquece as miniaturas já pedidas da pasta, para reler imagens que mudaram no disco. */
export function esquecerMiniaturas(pasta: string): void {
  const prefixo = `${pasta.replace(/\/+$/, '')}/`;
  for (const caminho of miniaturas.keys()) {
    if (caminho.startsWith(prefixo)) miniaturas.delete(caminho);
  }
}

export async function lerConfig(): Promise<{ config: ConfigLida; aviso: string | null }> {
  if (!dentroDoApp()) return { config: CONFIG_VAZIA, aviso: null };
  const lida = await invoke<{ config: ConfigLida; aviso: string | null }>('ler_config');
  return { config: lida.config, aviso: lida.aviso ?? null };
}

export async function salvarConfig(config: ConfigBiblioteca): Promise<void> {
  if (!dentroDoApp()) return;
  await invoke('salvar_config', { config });
}
