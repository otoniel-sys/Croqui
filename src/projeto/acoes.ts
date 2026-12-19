/** Salvar, salvar como, abrir e proteger alterações. Comandos, biblioteca e janela usam estas funções. */
import { esquecerAvisadas, marcarAvisadas } from '../editor/imagensAvisadas';
import { validarMapa } from '../model/esquema';
import {
  confirmarSubstituir,
  escolherArquivoParaAbrir,
  escolherOndeSalvar,
  existeArquivo,
  lerProjeto,
  salvarProjeto,
  type Copias,
} from '../platform/projeto';
import { mensagemDe, useAvisoStore } from '../store/avisoStore';
import { useBibliotecaStore } from '../store/bibliotecaStore';
import { temAlteracoes, useMapaStore } from '../store/mapaStore';
import { useUiStore } from '../store/uiStore';
import {
  EXTENSAO_MAPA,
  garantirExtensao,
  nomeComExtensao,
  nomeDeArquivoSeguro,
  resumirErros,
  textoFaltando,
} from './arquivo';

const avisar = (tipo: 'sucesso' | 'erro', texto: string) => useAvisoStore.getState().avisar(tipo, texto);
const SEM_JANELA = 'Não foi possível abrir a janela de arquivos. Ela só funciona no app do Croqui.';

/** Um salvamento por vez: dois juntos gravariam o mesmo arquivo temporário. */
let salvando = false;
/**
 * Cópias feitas nos salvamentos desta sessão. O mapa na memória continua apontando para a origem
 * (pasta da biblioteca); se ela sumir, o próximo salvamento usa a cópia em vez de perder a imagem.
 */
let copias: Copias = {};

async function salvarEm(caminho: string): Promise<boolean> {
  // O mapa lido aqui é o que vai para o disco: mudanças feitas enquanto grava continuam pendentes.
  const mapa = useMapaStore.getState().historico?.presente;
  if (!mapa || salvando) return false;
  salvando = true;
  try {
    const resultado = await salvarProjeto(caminho, mapa, copias);
    const { faltando } = resultado;
    copias = { ...copias, ...resultado.copias };
    useMapaStore.getState().marcarSalvo(caminho, mapa);
    useBibliotecaStore.getState().registrarMapa(caminho, mapa.nome);
    avisar('sucesso', `Mapa salvo em ${nomeComExtensao(caminho)}`);
    if (faltando.length > 0) avisar('erro', textoFaltando(faltando));
    return true;
  } catch (erro) {
    avisar('erro', `Não foi possível salvar o mapa. ${mensagemDe(erro)}`);
    return false;
  } finally {
    salvando = false;
  }
}

/** Pergunta onde salvar e grava. Devolve `false` se o usuário cancelar ou se der erro. */
export async function salvarComo(): Promise<boolean> {
  const { historico, arquivo } = useMapaStore.getState();
  if (!historico || salvando) return false;
  const sugestao = arquivo ?? `${nomeDeArquivoSeguro(historico.presente.nome)}${EXTENSAO_MAPA}`;
  let escolhido: string | null;
  try {
    escolhido = await escolherOndeSalvar(sugestao);
  } catch {
    avisar('erro', SEM_JANELA);
    return false;
  }
  if (!escolhido) return false;
  const final = garantirExtensao(escolhido);
  // A janela do Windows só confere o nome digitado (`Casa.json`). Se a extensão mudou e o
  // `.mapa.json` já existe, o Windows não perguntou: pergunta aqui.
  if (final !== escolhido) {
    try {
      if ((await existeArquivo(final)) && !(await confirmarSubstituir(nomeComExtensao(final)))) return false;
    } catch (erro) {
      avisar('erro', `Não foi possível salvar o mapa. ${mensagemDe(erro)}`);
      return false;
    }
  }
  return salvarEm(final);
}

/** Grava no arquivo aberto; um mapa nunca salvo pergunta onde, como "Salvar como". */
export async function salvar(): Promise<boolean> {
  const { arquivo } = useMapaStore.getState();
  return arquivo ? salvarEm(arquivo) : salvarComo();
}

/** Lê, valida e abre o mapa. Um arquivo ruim dá erro e não troca o mapa aberto. */
export async function abrirArquivo(caminho: string): Promise<void> {
  const falhou = (motivo: string) => avisar('erro', `Não foi possível abrir ${nomeComExtensao(caminho)}. ${motivo}`);
  let lido: { mapa: unknown; faltando: string[] };
  try {
    lido = await lerProjeto(caminho);
  } catch (erro) {
    falhou(mensagemDe(erro));
    return;
  }
  const resultado = validarMapa(lido.mapa);
  if (!resultado.ok) {
    falhou(resumirErros(resultado.erros));
    return;
  }

  const { mapa } = resultado;
  const { faltando } = lido;
  protegerAlteracoes(() => {
    esquecerAvisadas();
    marcarAvisadas(faltando);
    useMapaStore.getState().abrirMapa(mapa, caminho);
    useBibliotecaStore.getState().registrarMapa(caminho, mapa.nome);
    if (faltando.length > 0) avisar('erro', textoFaltando(faltando));
  });
}

/** Janela do Windows para escolher o mapa e, depois, abre. */
export async function escolherEAbrir(): Promise<void> {
  let caminho: string | null;
  try {
    caminho = await escolherArquivoParaAbrir();
  } catch {
    avisar('erro', SEM_JANELA);
    return;
  }
  if (caminho) await abrirArquivo(caminho);
}

/**
 * Executa `acao` se não houver alterações pendentes. Com alterações, abre o aviso (Salvar,
 * Descartar ou Cancelar), e a ação só acontece depois de salvar ou descartar.
 */
export function protegerAlteracoes(acao: () => void): void {
  if (temAlteracoes(useMapaStore.getState())) useUiStore.getState().abrirAlteracoesNaoSalvas(acao);
  else acao();
}
