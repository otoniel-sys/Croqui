import { z } from 'zod';

// Mensagens de erro do zod em português.
z.config(z.locales.pt());

export const VERSAO_MAPA = 1;
export const PX_POR_QUADRADO_PADRAO = 140;
/** Limite de quadrados por lado. 100 × 140 px fica perto do limite de imagem do WebView2. */
export const GRADE_MIN = 1;
export const GRADE_MAX = 100;

const tamanhoGrade = z.number().int().min(GRADE_MIN).max(GRADE_MAX);
const tamanho = z.number().positive();

const esquemaGrade = z.object({
  colunas: tamanhoGrade,
  linhas: tamanhoGrade,
  pxPorQuadrado: z.number().int().positive(),
});

const cor = z.string().regex(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i, 'Cor inválida: use o formato #rrggbb');
const quadradoInteiro = z.number().int().min(0);

/** Um mapa dentro do mosaico, em quadrados: `x` e `y` são o canto superior esquerdo. */
const esquemaParteMosaico = z.object({
  imagemId: z.string(),
  x: quadradoInteiro,
  y: quadradoInteiro,
  colunas: tamanhoGrade,
  linhas: tamanhoGrade,
});

const esquemaFundo = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('cor'), cor }),
  /** A textura se repete a cada `quadrados` quadrados. */
  z.object({ tipo: z.literal('textura'), imagemId: z.string(), quadrados: tamanho }),
  /** A imagem é esticada para cobrir a grade inteira. */
  z.object({ tipo: z.literal('imagem'), imagemId: z.string() }),
  /** Mapas lado a lado, cada um esticado no seu retângulo; `cor` pinta o que sobra. */
  z.object({
    tipo: z.literal('mosaico'),
    cor,
    partes: z.array(esquemaParteMosaico).min(1, 'O mosaico precisa de pelo menos um mapa'),
  }),
]);

const esquemaImagem = z.object({
  id: z.string().min(1),
  /** No `.mapa.json`: caminho relativo. Na memória: caminho completo. */
  arquivo: z.string().min(1),
  larguraPx: z.number().int().positive(),
  alturaPx: z.number().int().positive(),
});

const esquemaCamada = z.object({
  id: z.string().min(1),
  nome: z.string(),
  visivel: z.boolean(),
  travada: z.boolean(),
});

/** Medidas em quadrados. `x` e `y` são o centro; a rotação é em graus, no sentido horário. */
const esquemaObjeto = z.object({
  id: z.string().min(1),
  nome: z.string(),
  imagemId: z.string(),
  x: z.number(),
  y: z.number(),
  w: tamanho,
  h: tamanho,
  rotacao: z.number().min(0).lt(360),
});

const esquemaProp = esquemaObjeto.extend({ camadaId: z.string() });

export const CATEGORIAS_TOKEN = ['jogador', 'npc', 'criatura', 'item'] as const;

const esquemaToken = esquemaObjeto.extend({
  categoria: z.enum(CATEGORIAS_TOKEN),
  descricao: z.string(),
});

/** Na névoa, `x` e `y` são o canto superior esquerdo. */
const esquemaNevoa = z.object({
  id: z.string().min(1),
  tipo: z.literal('retangulo'),
  x: z.number(),
  y: z.number(),
  w: tamanho,
  h: tamanho,
});

const esquemaMapa = z
  .object({
    versao: z.literal(VERSAO_MAPA),
    nome: z.string(),
    grid: esquemaGrade,
    background: esquemaFundo,
    imagens: z.record(z.string(), esquemaImagem),
    /** De baixo para cima. */
    camadas: z.array(esquemaCamada).min(1, 'O mapa precisa de pelo menos uma camada'),
    /** A ordem decide quem fica na frente dentro da mesma camada. */
    props: z.array(esquemaProp),
    /** Sempre acima dos props. */
    tokens: z.array(esquemaToken),
    /** Sempre acima dos tokens. */
    fog: z.array(esquemaNevoa),
    /** Pedido que gerou o mapa, para "Gerar de novo". */
    geracao: z.object({ descricao: z.string() }).optional(),
  })
  .superRefine((mapa, ctx) => {
    const erro = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message });

    for (const [chave, imagem] of Object.entries(mapa.imagens)) {
      if (imagem.id !== chave) erro(['imagens', chave, 'id'], `O id deveria ser "${chave}"`);
    }

    const imagemExiste = (id: string) => Object.hasOwn(mapa.imagens, id);
    const fundo = mapa.background;
    if (fundo.tipo === 'mosaico') {
      fundo.partes.forEach((parte, i) => {
        if (!imagemExiste(parte.imagemId)) erro(['background', 'partes', i, 'imagemId'], `Imagem "${parte.imagemId}" não existe`);
        if (parte.x + parte.colunas > mapa.grid.colunas || parte.y + parte.linhas > mapa.grid.linhas) {
          erro(['background', 'partes', i], 'O mapa passa da grade');
        }
      });
    } else if (fundo.tipo !== 'cor' && !imagemExiste(fundo.imagemId)) {
      erro(['background', 'imagemId'], `Imagem "${fundo.imagemId}" não existe`);
    }

    const camadas = new Set<string>();
    mapa.camadas.forEach((camada, i) => {
      if (camadas.has(camada.id)) erro(['camadas', i, 'id'], `Id "${camada.id}" repetido`);
      camadas.add(camada.id);
    });

    const objetos = new Set<string>();
    const conferirId = (lista: string, i: number, id: string) => {
      if (objetos.has(id)) erro([lista, i, 'id'], `Id "${id}" repetido`);
      objetos.add(id);
    };
    const conferirImagem = (lista: string, i: number, id: string) => {
      if (!imagemExiste(id)) erro([lista, i, 'imagemId'], `Imagem "${id}" não existe`);
    };

    mapa.props.forEach((prop, i) => {
      conferirId('props', i, prop.id);
      conferirImagem('props', i, prop.imagemId);
      if (!camadas.has(prop.camadaId)) {
        erro(['props', i, 'camadaId'], `Camada "${prop.camadaId}" não existe`);
      }
    });
    mapa.tokens.forEach((token, i) => {
      conferirId('tokens', i, token.id);
      conferirImagem('tokens', i, token.imagemId);
    });
    mapa.fog.forEach((nevoa, i) => conferirId('fog', i, nevoa.id));
  });

export type Mapa = z.infer<typeof esquemaMapa>;
export type Grade = z.infer<typeof esquemaGrade>;
export type Fundo = z.infer<typeof esquemaFundo>;
export type ParteMosaico = z.infer<typeof esquemaParteMosaico>;
export type Imagem = z.infer<typeof esquemaImagem>;
export type Camada = z.infer<typeof esquemaCamada>;
export type Objeto = z.infer<typeof esquemaObjeto>;
export type Prop = z.infer<typeof esquemaProp>;
export type Token = z.infer<typeof esquemaToken>;
export type CategoriaToken = Token['categoria'];
export type Nevoa = z.infer<typeof esquemaNevoa>;

/** Ids das imagens que o fundo usa. */
export function imagensDoFundo(fundo: Fundo): string[] {
  switch (fundo.tipo) {
    case 'cor':
      return [];
    case 'mosaico':
      return fundo.partes.map((parte) => parte.imagemId);
    default:
      return [fundo.imagemId];
  }
}

export type ResultadoValidacao = { ok: true; mapa: Mapa } | { ok: false; erros: string[] };

/** Confere um mapa lido de arquivo. Os erros dizem onde está o problema, como `props[2].w: ...`. */
export function validarMapa(dados: unknown): ResultadoValidacao {
  if (!pareceMapa(dados)) return { ok: false, erros: ['Este arquivo não é um mapa do Croqui.'] };
  if (deVersaoMaisNova(dados)) {
    return { ok: false, erros: ['Este mapa foi salvo por uma versão mais nova do Croqui.'] };
  }
  const resultado = esquemaMapa.safeParse(dados);
  if (resultado.success) return { ok: true, mapa: resultado.data };
  return {
    ok: false,
    erros: resultado.error.issues.map((issue) => `${caminhoLegivel(issue.path)}: ${issue.message}`),
  };
}

/** Sem `versao` nem `grid`, é outro tipo de JSON: listar campos internos só confundiria. */
function pareceMapa(dados: unknown): boolean {
  if (typeof dados !== 'object' || dados === null || Array.isArray(dados)) return false;
  return 'versao' in dados || 'grid' in dados;
}

function deVersaoMaisNova(dados: unknown): boolean {
  if (typeof dados !== 'object' || dados === null || !('versao' in dados)) return false;
  return typeof dados.versao === 'number' && dados.versao > VERSAO_MAPA;
}

function caminhoLegivel(caminho: readonly PropertyKey[]): string {
  if (caminho.length === 0) return 'mapa';
  return caminho
    .map((parte, i) => (typeof parte === 'number' ? `[${parte}]` : `${i > 0 ? '.' : ''}${String(parte)}`))
    .join('');
}
