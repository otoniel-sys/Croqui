/** Como o Croqui fala com cada provedor e com que modelo, a partir do que o usuário já escolheu. */
import type { ConfigIa } from '../platform/biblioteca';
import { MODELO_PADRAO, type Conexao, type Provedor } from '../platform/ia';
import { modelosDaAssinatura } from './modelos';

/** O GPT ainda não funciona pelo plano. */
export const TEM_ASSINATURA: readonly Provedor[] = ['claude', 'gemini'];

/** Quem nunca escolheu usa a assinatura, a não ser que já usasse a chave (tinha modelo guardado). */
export function conexaoDe(ia: ConfigIa, provedor: Provedor): Conexao {
  if (!TEM_ASSINATURA.includes(provedor)) return 'api';
  return ia.conexoes?.[provedor] ?? (ia.modelos[provedor] ? 'api' : 'assinatura');
}

/** Modelo escolhido na conexão em uso, ou o padrão dela; `null` se ainda não há. */
export function modeloEmUso(ia: ConfigIa, provedor: Provedor): string | null {
  if (conexaoDe(ia, provedor) === 'api') return ia.modelos[provedor] ?? MODELO_PADRAO[provedor] ?? null;
  return ia.modelosAssinatura?.[provedor] ?? modelosDaAssinatura(provedor)[0]?.id ?? null;
}

/** Gerar é uma chamada de texto curta: pela assinatura não precisa do modelo mais caro. */
export const MODELO_PARA_GERAR: Partial<Record<Provedor, string>> = { claude: 'sonnet', gemini: 'gemini-helium-low' };

/** Modelo para gerar mapas. Pela chave, o mesmo da leitura (o usuário escolheu da lista do Testar). */
export function modeloParaGerar(ia: ConfigIa, provedor: Provedor): string | null {
  if (conexaoDe(ia, provedor) === 'api') return modeloEmUso(ia, provedor);
  return ia.modelosGerar?.[provedor] ?? MODELO_PARA_GERAR[provedor] ?? null;
}

/** Guarda o modelo na conexão em uso, sem mexer no da outra. */
export function comModelo(ia: ConfigIa, provedor: Provedor, modelo: string): ConfigIa {
  return conexaoDe(ia, provedor) === 'api'
    ? { ...ia, modelos: { ...ia.modelos, [provedor]: modelo } }
    : { ...ia, modelosAssinatura: { ...ia.modelosAssinatura, [provedor]: modelo } };
}
