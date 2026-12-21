/** Regras da cota da assinatura: níveis de aviso, hora em que renova e quanto uma leitura gastou. */
import { ROTULO_PROVEDOR, type JanelaCota, type Provedor } from '../platform/ia';

/** Do mais tranquilo ao pior: a ordem importa para saber se a cota subiu de nível. */
export const NIVEIS = ['normal', 'informa', 'aviso', 'critico', 'esgotada'] as const;
export type NivelCota = (typeof NIVEIS)[number];

const COMECO: Record<Exclude<NivelCota, 'normal'>, number> = { informa: 65, aviso: 75, critico: 90, esgotada: 100 };

export function nivelDe(usado: number): NivelCota {
  if (usado >= COMECO.esgotada) return 'esgotada';
  if (usado >= COMECO.critico) return 'critico';
  if (usado >= COMECO.aviso) return 'aviso';
  return usado >= COMECO.informa ? 'informa' : 'normal';
}

export function piorJanela(cota: JanelaCota[]): JanelaCota | null {
  return cota.reduce<JanelaCota | null>((pior, atual) => (pior && pior.usado >= atual.usado ? pior : atual), null);
}

const MESES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const DIA_MS = 24 * 60 * 60 * 1000;

/** "Dec 21, 12:50pm", no horário do computador e sem o ano. */
function dataDoTexto(texto: string, agora: Date): Date | null {
  const partes = /^([a-z]{3})[a-z]* (\d{1,2}),? (?:at )?(\d{1,2})(?::(\d{2}))?\s?(am|pm)$/i.exec(texto.trim());
  if (!partes) return null;
  const mes = MESES.indexOf(partes[1]!.toLowerCase());
  if (mes < 0) return null;
  const hora = (Number(partes[3]) % 12) + (partes[5]!.toLowerCase() === 'pm' ? 12 : 0);
  const noAno = (ano: number) => new Date(ano, mes, Number(partes[2]), hora, Number(partes[4] ?? 0));
  const nesteAno = noAno(agora.getFullYear());
  // Em dezembro, "Jan 2" é do ano que vem.
  return agora.getTime() - nesteAno.getTime() > 180 * DIA_MS ? noAno(agora.getFullYear() + 1) : nesteAno;
}

function lerData(renova: string, agora: Date): Date | null {
  if (/^\d+$/.test(renova)) return new Date(Number(renova) * 1000);
  const data = /^\d{4}-/.test(renova) ? new Date(renova) : dataDoTexto(renova, agora);
  return data && !Number.isNaN(data.getTime()) ? data : null;
}

/** "12:50" hoje, "ter 9:00" nesta semana, "sáb 2/1 0:00" depois; `null` se não deu para entender. */
export function quandoRenova(renova: string | null, agora: Date): string | null {
  const data = renova === null ? null : lerData(renova, agora);
  if (!data) return null;
  const hora = `${data.getHours()}:${String(data.getMinutes()).padStart(2, '0')}`;
  const meiaNoite = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((meiaNoite(data) - meiaNoite(agora)) / DIA_MS);
  if (dias === 0) return hora;
  const dia = DIAS[data.getDay()];
  return dias > 0 && dias <= 6 ? `${dia} ${hora}` : `${dia} ${data.getDate()}/${data.getMonth() + 1} ${hora}`;
}

/** De que cota o modelo gasta: no Antigravity, o Claude tem uma separada da do Gemini. */
export function grupoDaCota(provedor: Provedor, modelo: string | null): string {
  return provedor === 'gemini' && modelo?.startsWith('claude') ? 'claudePeloAntigravity' : provedor;
}

/** Nome para o usuário da cota de `grupoDaCota`. */
export function nomeDaCota(grupo: string): string {
  return grupo === 'claudePeloAntigravity' ? 'Claude pelo Antigravity' : ROTULO_PROVEDOR[grupo as Provedor];
}

export const ROTULO_JANELA: Record<JanelaCota['janela'], string> = { sessao: 'sessão', semana: 'semana' };

export function textoDoAviso(nome: string, janela: JanelaCota, agora: Date): string {
  const usou = `Você já usou ${Math.floor(janela.usado)}% da ${ROTULO_JANELA[janela.janela]} do ${nome}.`;
  const quando = quandoRenova(janela.renova, agora);
  if (!quando) return usou;
  return `${usou} Renova ${/^\d/.test(quando) ? 'às ' : ''}${quando}.`;
}

/** Os programas arredondam diferente em cada pergunta: até 1 ponto a menos não é renovação. */
const FOLGA_DO_ARREDONDAMENTO = 1;

/** Quanto a sessão subiu entre as duas medidas; `null` se faltou alguma ou se ela renovou no meio. */
export function gastoDaSessao(antes: JanelaCota[] | null, depois: JanelaCota[] | null): number | null {
  const sessao = (cota: JanelaCota[] | null) => cota?.find((janela) => janela.janela === 'sessao')?.usado;
  const [comeco, fim] = [sessao(antes), sessao(depois)];
  if (comeco === undefined || fim === undefined || fim < comeco - FOLGA_DO_ARREDONDAMENTO) return null;
  return Math.max(0, fim - comeco);
}
