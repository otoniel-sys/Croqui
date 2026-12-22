# Gerar do banco e povoar — Plano de implementação (Etapa 8)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O usuário descreve a cena na janela Gerar mapa (Ctrl+G) e recebe, aberto no editor, um mapa do banco (um local ou dois lado a lado) com os tokens nos quadrados livres, pronto para ajustar e desfazer.

**Architecture:** Uma chamada de texto, sem imagem, pede à IA um plano em JSON: qual local usar, quais tokens e em que cômodo. O plano passa pelo `zod`. Todo o resto é código nosso e puro, com testes: filtrar o banco, montar o fundo (imagem ou mosaico), escolher a imagem de cada token, criar o token genérico e posicionar só em quadrados livres. Uma store junta as peças e abre o mapa. A tela Rever leitura deixa corrigir a ocupação que a IA leu.

**Tech Stack:** Tauri 2, Rust, React 19, TypeScript strict, Zustand, zod 4, Konva, Vitest, cargo test.

**Spec:** `docs/superpowers/specs/2026-12-04-gerador-de-mapas-design.md` (seção "3. Gerar um mapa"), com a regra de gasto da seção 7 de `docs/superpowers/specs/2026-12-19-ia-pelas-assinaturas-design.md`.

## Global Constraints

- **Fica para a Etapa 10:** as opções "Gerar com IA" (mapa novo) e "Gerar os que faltam" (tokens novos) da proposta. Elas não aparecem na janela agora, nem desativadas.

- **Nenhuma dependência nova**, nem no Cargo nem no npm.
- **Gasto:** gerar um mapa faz **uma** chamada de texto, **sem imagem**. A IA recebe só descrição, etiquetas, nomes dos cômodos e passagens das leituras, **nunca a grade de ocupação**. Escolher imagens e posicionar tokens não usa IA.
- **Mesma conexão de sempre:** o provedor e a conexão (assinatura ou chave) são os de Configurações de IA. Antes da chamada pela assinatura valem as mesmas travas de Ler o banco: login que cobra por uso é recusado, cota em 100% recusa, cota em 90% ou mais pede confirmação. Nunca trocar de conexão ou de provedor sozinho.
- **Modelo para gerar:** pela assinatura, Claude `sonnet` e Gemini `gemini-helium-low` por padrão, guardados em `ia.modelosGerar`. Pela chave, o modelo da chave já escolhido.
- **Token nunca em parede nem fora do mapa:** só quadrados `.` da ocupação, sem sobrepor outro token. Isso é garantido pelo código.
- **Só ler** as pastas do usuário. O token genérico é gravado na pasta de dados do app (`tokens-genericos/`, ao lado de `banco.json`), nunca nas pastas do usuário.
- **Mapas e leituras antigos continuam abrindo** (campos novos são opcionais).
- **Arte oficial de Ordem Paranormal nunca vai no app.** O catálogo da Tarefa 3 tem só nomes e etiquetas.
- **Texto e visual:** português; `src/theme/tokens.css` e `src/components/ui/`, sem valor solto. Usar as skills `frontend-design` e `design-system` nas Tarefas 1, 9 e 10.
- **Git:** caminhos explícitos, nunca `git add -A`. Ramo `etapa-8-gerar-e-povoar`, a partir do `main`.
- **Antes de fechar uma tarefa**, em paralelo: `npx tsc --noEmit`, `npm run lint`, `npm test` e `cargo test` (em `src-tauri/`).

## Review Focus

1. **A IA devolve um cômodo com outro nome** ("cela 2" para "Celas") ou um código de local que não existe: o cômodo vira o mais parecido ou "qualquer", com aviso; local inexistente é descartado; sem nenhum local válido, erro claro. Testes nas Tarefas 4 e 6.
2. **Cômodo sem espaço, ou mapa quase todo parede:** os tokens vão para o cômodo vizinho mais próximo e, sem espaço nenhum, ficam de fora com aviso. Nunca caem em parede. Testes na Tarefa 4.
3. **Dois locais lado a lado passam de 100 quadrados:** usa só o primeiro, com aviso. Teste na Tarefa 5.
4. **Leitura de um local que sumiu da biblioteca** (pasta removida ou renomeada): não entra na lista para a IA, porque a imagem não abriria. Teste na Tarefa 6.
5. **Cancelar a janela enquanto a IA responde:** a resposta que chega depois é descartada e nenhum mapa abre por cima do atual. Teste na Tarefa 8.

---

## Tarefa 1: Correções do teste da Etapa 7

**Files:**
- Modify: `src/model/sugerirGrade.ts`, `src/model/sugerirGrade.test.ts`
- Modify: `src/gerador/leitura.ts`, `src/gerador/leitura.test.ts`
- Modify: `src/store/bancoStore.ts`, `src/store/bancoStore.test.ts`
- Modify: `src/dialogs/NovoMapa.tsx`, `src/dialogs/LerBanco.tsx`, `src/dialogs/LerBanco.module.css`
- Modify: `src/panels/Biblioteca.tsx`, `src/panels/Biblioteca.module.css`

**Interfaces:**
- Produces:
  - `SugestaoGrade` ganha `nomeRecusado?: { colunas: number; linhas: number }`: havia um tamanho no nome (do arquivo ou de uma pasta), mas a proporção não serve para a imagem.
  - `leituraDoLocal(local: Local, leituras: Record<string, LeituraMapa>): LeituraMapa | null` em `src/gerador/leitura.ts`.
  - `naoLidos` passa a usar `leituraDoLocal`.

- [ ] **Passo 1: testes que falham**

`sugerirGrade.test.ts`:
- `sugerirGrade(1500, 1800, 'C:/m/Igreja 13x26 - Porão/porao.jpg')` devolve `origem: 'pixels'` e `nomeRecusado: { colunas: 13, linhas: 26 }`.
- `sugerirGrade(1820, 3640, 'C:/m/Igreja 13x26/igreja.jpg')` devolve `origem: 'nome'` e nenhum `nomeRecusado`.
- Sem tamanho no nome, nenhum `nomeRecusado`.

`leitura.test.ts`, `leituraDoLocal`:
- acha pela id do local;
- sem leitura com a id, acha a leitura cujo `arquivo` (comparado com `chaveDoCaminho`) é uma das variações do local **e** cuja grade (colunas e linhas) é igual a `gradeDoLocal(local)`;
- mesmo arquivo com grade diferente: `null` (a pasta foi renomeada com outro tamanho; precisa ler de novo).

`bancoStore.test.ts`: `naoLidos` não lista um local cuja leitura antiga ficou com outra id, mas tem o mesmo arquivo e a mesma grade.

- [ ] **Passo 2:** `npm test -- sugerirGrade leitura bancoStore`. Esperado: FALHA nos testes novos.

- [ ] **Passo 3: implementar**
- `peloNome` guarda o primeiro tamanho achado que foi recusado pela proporção; `sugerirGrade` o devolve em `nomeRecusado` quando a origem final não é `nome`.
- `leituraDoLocal` como nos testes. É o fim da pendência "um arquivo novo de outra proporção na mesma pasta muda o id de um local já lido".

- [ ] **Passo 4: telas**
- **Novo mapa:** com `nomeRecusado`, o texto da sugestão diz: `O nome diz 13x26, mas a imagem não tem essa proporção. Usei 50 × 60 pelos pixels.`
- **Ler o banco:** na confirmação, uma lista "Confira o tamanho" com cada local pendente que tem `nomeRecusado`: `Igreja 13x26 - Porão: o nome diz 13x26, mas a imagem não tem essa proporção. Ponha o tamanho certo no nome da pasta antes de ler.` A lista não impede ler.
- **Biblioteca:** quando a aba já tem pasta, um botão secundário "Importar outra pasta" (tamanho `sm`) fica visível abaixo da busca. O ícone do cabeçalho continua.

- [ ] **Passo 5:** `npm test`, `npx tsc --noEmit`, `npm run lint`. Esperado: tudo passa.

- [ ] **Passo 6: commit**
```bash
git add src/model/sugerirGrade.ts src/model/sugerirGrade.test.ts src/gerador/leitura.ts src/gerador/leitura.test.ts src/store/bancoStore.ts src/store/bancoStore.test.ts src/dialogs/NovoMapa.tsx src/dialogs/LerBanco.tsx src/dialogs/LerBanco.module.css src/panels/Biblioteca.tsx src/panels/Biblioteca.module.css
git commit -m "fix(banco): avisar tamanho do nome que não serve, achar leitura antiga e importar outra pasta"
```

---

## Tarefa 2: Fundo mosaico e origem da geração no modelo

**Files:**
- Modify: `src/model/esquema.ts`, `src/model/esquema.test.ts`
- Modify: `src/model/operacoes.ts`, `src/model/operacoes.test.ts`
- Modify: `src/model/criar.ts`
- Modify: `src/editor/CamadaFundo.tsx`

**Interfaces:**
- Produces:
  - `Fundo` ganha `{ tipo: 'mosaico'; cor: string; partes: ParteMosaico[] }`, com `ParteMosaico = { imagemId: string; x: number; y: number; colunas: number; linhas: number }` (inteiros, em quadrados; `x`, `y` = canto superior esquerdo). `cor` pinta a sobra.
  - `Mapa` ganha `geracao?: { descricao: string }`.
  - `COR_SOBRA_MOSAICO = '#141414'` em `src/model/criar.ts`.
  - `imagensDoFundo(fundo: Fundo): string[]` em `src/model/esquema.ts` (ids usados pelo fundo).

- [ ] **Passo 1: testes que falham** (`esquema.test.ts`, `operacoes.test.ts`)
- mosaico com duas partes dentro da grade é válido;
- parte com `imagemId` inexistente dá erro em `background.partes[1].imagemId`;
- parte que passa da grade (`x + colunas > grid.colunas`) dá erro;
- mosaico sem partes dá erro;
- mapa com `geracao: { descricao: 'porão' }` é válido; mapa sem `geracao` continua válido;
- `imagensDoFundo` devolve `[]` para cor, `[id]` para imagem e textura e os ids das partes para mosaico;
- `definirFundo` recusa (devolve o mesmo mapa) mosaico com imagem que não existe.

- [ ] **Passo 2:** `npm test -- esquema operacoes`. Esperado: FALHA.

- [ ] **Passo 3: implementar** no `esquemaFundo`, no `superRefine` (usando `imagensDoFundo`) e em `definirFundo`.

- [ ] **Passo 4: desenhar** em `CamadaFundo`: mosaico = `Rect` com `cor` na grade inteira e, por cima, cada parte esticada no seu retângulo (`x * pxPorQuadrado`…), cada uma com o mesmo tratamento de carga e erro de `FundoComImagem`.

- [ ] **Passo 5:** `npm test`, `npx tsc --noEmit`, `npm run lint`. Esperado: tudo passa.

- [ ] **Passo 6: commit**
```bash
git add src/model/esquema.ts src/model/esquema.test.ts src/model/operacoes.ts src/model/operacoes.test.ts src/model/criar.ts src/editor/CamadaFundo.tsx
git commit -m "feat(mapa): fundo mosaico e descrição da geração"
```

---

## Tarefa 3: Catálogo de Ordem Paranormal e imagem de cada token

**Files:**
- Create: `src/gerador/sistemas/ordemParanormal.ts`
- Create: `src/gerador/tokens.ts`, `src/gerador/tokens.test.ts`

**Interfaces:**
- Produces:
  - `type EntradaCatalogo = { nome: string; categoria: CategoriaToken; etiquetas: string[] }` e `CATALOGO_OP: readonly EntradaCatalogo[]`.
  - `catalogoParaIa(catalogo: readonly EntradaCatalogo[]): string`: uma linha por categoria (`Criaturas: …`, `NPCs: …`, `Itens: …`), nomes separados por vírgula.
  - `palavrasDoNome(nome: string): string[]`: normalizado, sem números, sem `de/da/do/das/dos/e/o/a`, sem o que estiver entre `(` `)` ou `{` `}`.
  - `escolherImagens(pedido: { nome: string; etiquetas: string[] }, itens: ItemBiblioteca[], favoritos: ReadonlySet<string>): ItemBiblioteca[]`: as imagens empatadas com a melhor nota (variações do mesmo token), ou `[]`.

**O catálogo (conferir com o usuário ao aprovar este plano):** os nomes de criaturas saíram das pastas de tokens do usuário em 2026-12-22; as etiquetas de cada criatura são o nome e o elemento.

| Categoria | Nomes |
|---|---|
| Criatura, Sangue | Zumbi de Sangue, Zumbi de Sangue Bestial, Zumbi de Sangue Fervente, Aberração de Carne, Aniquilação, Carente, Dama de Carne, Diabo, Kerberus, Minotauro, Mulher Afogada, Titã de Sangue, Enpap-X Transformado |
| Criatura, Morte | Aracnasita, Carniçal Preto da Morte, Ceifador Espiral, Deus da Morte, Enraizado, Escutado, Esqueleto de Lodo, Marionete, Múmia Xifópaga, Nidere, Sempiternal, Succ, Campeão de Morte |
| Criatura, Conhecimento | Bicho Papão, Espreitador, Estrangeiro, Existido, Lembrado, Máscara do Desespero, Ocioso, Parasita de Culpa, Silhueta, Vulto |
| Criatura, Energia | Anfitrião, Anomiático, Anárquico, Anárquico Descontrolado, Ciborgue, Infecticídio, Perturbado de Energia, Sukkalgir, Telopsita com Espirais, Viajante, Zumbi Eletrizante, Bestial Eletrizante |
| Criatura, Degolificada | Degolificada, Degolificada Conturbada, Degolificada Decrépita, Degolificada Devorada, Degolificada Gnóstica |
| Criatura, sem elemento | Faminto, Mímico, Mímico Adormecido, Matuto, Armadura de S.B., O Guarda, Observador |
| NPC | Agente da Ordem, Cultista, Ocultista, Combatente, Especialista, Policial, Segurança, Mercenário, Civil, Criança, Mãe, Cozinheiro, Camareira, Padre, Médico |
| Item | Chave, Documento, Livro, Arma, Kit médico, Lanterna, Componente ritualístico, Item amaldiçoado, Corpo |

- [ ] **Passo 1: testes que falham** (`tokens.test.ts`, com itens criados por `criarItens` numa pasta `C:/t` de categoria `tokens`)
- `palavrasDoNome('004. (🎲) Zumbi Eletrizante {Lupi}')` → `['zumbi', 'eletrizante']`;
- pedido "Zumbi de Sangue" escolhe `Criaturas/Sangue/Zumbi de Sangue.png` e não `Criaturas/Sangue/Carente.png` (só a pasta combina: **pelo menos uma palavra do nome pedido precisa estar no nome do arquivo**);
- pedido "Zumbi Eletrizante" devolve as nove variações `004. (n) Zumbi Eletrizante.png` empatadas;
- com duas imagens empatadas e uma favorita, só a favorita volta;
- nota = 3 × palavras do nome pedido no nome do arquivo + 1 × etiquetas do pedido nas etiquetas do item (que incluem as pastas); "Zumbi de Sangue" prefere `Zumbi de Sangue.png` a `Zumbi de Sangue Bestial.png` (empate na nota → nome do arquivo com menos palavras);
- pedido sem nada parecido → `[]`;
- `catalogoParaIa(CATALOGO_OP)` tem três linhas, começando por `Criaturas:`, `NPCs:` e `Itens:`;
- todo nome de `CATALOGO_OP` é único depois de `normalizar`.

- [ ] **Passo 2:** `npm test -- tokens`. Esperado: FALHA.

- [ ] **Passo 3: implementar** o catálogo (tabela acima) e as funções.

- [ ] **Passo 4:** `npm test -- tokens`. Esperado: PASSA.

- [ ] **Passo 5: commit**
```bash
git add src/gerador/sistemas/ordemParanormal.ts src/gerador/tokens.ts src/gerador/tokens.test.ts
git commit -m "feat(gerador): catálogo de Ordem Paranormal e escolha da imagem dos tokens"
```

---

## Tarefa 4: Posicionar os tokens só em quadrados livres

**Files:**
- Create: `src/gerador/posicionar.ts`, `src/gerador/posicionar.test.ts`

**Interfaces:**
- Produces:
```ts
export type Retangulo = { nome: string; x: number; y: number; w: number; h: number };
export type GrupoParaPosicionar = { chave: string; quantidade: number; tamanho: 1 | 2 | 3; onde: string };
export type Posicao = { chave: string; indice: number; x: number; y: number; tamanho: 1 | 2 | 3 }; // canto superior esquerdo, em quadrados
export function acharComodo(onde: string, comodos: Retangulo[]): Retangulo | null;
export function posicionar(
  grupos: GrupoParaPosicionar[],
  ocupacao: string[],
  comodos: Retangulo[],
  aleatorio?: () => number,
): { posicoes: Posicao[]; avisos: string[] };
```

**Regras:**
- Um token de tamanho `t` ocupa `t × t` quadrados; todos precisam ser `.` e ainda não usados.
- `acharComodo`: "qualquer" ou vazio → `null`; senão o cômodo com o mesmo nome depois de `normalizar`; senão aquele em que um nome contém o outro; senão o que divide mais palavras com `onde`; senão `null`.
- Região do grupo: o cômodo achado; sem cômodo, o mapa inteiro. `onde` que não era "qualquer" e não achou cômodo dá o aviso `Cômodo "cela 2" não existe; Zumbi de Sangue ficou em qualquer lugar.`
- O primeiro do grupo fica no quadrado livre da região mais perto do centro dela, sorteando entre os empatados com `aleatorio`. Os outros ficam no livre mais perto do primeiro com pelo menos um quadrado de folga de qualquer token já posto; sem lugar com folga, encostados.
- Região cheia: os que faltam vão para o cômodo com espaço cujo centro é o mais perto, e depois para o mapa inteiro, com o aviso `Não coube tudo em Altar: 2 de Cultista foram para Nave.`
- Sem espaço no mapa: o token fica de fora, com o aviso `Sem espaço livre para 1 de Zumbi de Sangue.`
- Grupos maiores primeiro (tamanho, depois quantidade), para as criaturas grandes acharem lugar.

- [ ] **Passo 1: testes que falham**
- nenhum token cai em `#` nem sobrepõe outro, num mapa 10×10 com paredes, para 20 tokens de tamanhos 1 a 3 (conferir quadrado por quadrado);
- um grupo de 3 no cômodo `Celas` fica todo dentro de `Celas` e com folga entre eles quando há espaço;
- `acharComodo('cela 2', [Celas, Nave])` → `Celas`; `acharComodo('qualquer', …)` → `null`; `acharComodo('cozinha', [Celas, Nave])` → `null`;
- cômodo só com `#` manda o grupo para o cômodo vizinho, com o aviso;
- mapa todo `#` menos 2 quadrados, com 3 tokens: 2 postos e 1 aviso de "Sem espaço livre";
- token de tamanho 2 nunca fica com parte fora da grade;
- com o mesmo `aleatorio`, o resultado é sempre o mesmo.

- [ ] **Passo 2:** `npm test -- posicionar`. Esperado: FALHA.
- [ ] **Passo 3: implementar.**
- [ ] **Passo 4:** `npm test -- posicionar`. Esperado: PASSA.
- [ ] **Passo 5: commit**
```bash
git add src/gerador/posicionar.ts src/gerador/posicionar.test.ts
git commit -m "feat(gerador): posicionar tokens só em quadrados livres"
```

---

## Tarefa 5: Montar o fundo e o mapa gerado

**Files:**
- Create: `src/gerador/montar.ts`, `src/gerador/montar.test.ts`

**Interfaces:**
- Consumes: `LeituraMapa` (Tarefa 1), `Fundo` mosaico e `COR_SOBRA_MOSAICO` (Tarefa 2), `posicionar` e `Retangulo` (Tarefa 4).
- Produces:
```ts
export type FundoMontado = {
  colunas: number; linhas: number;
  fundo: Fundo; imagens: Imagem[];
  ocupacao: string[]; comodos: Retangulo[];
  avisos: string[];
};
export function montarFundo(leituras: [LeituraMapa] | [LeituraMapa, LeituraMapa], lado: 'leste' | 'sul', gerarId?: () => string): FundoMontado;

export type TokenDoPlano = { nome: string; categoria: CategoriaToken; quantidade: number; tamanho: 1 | 2 | 3; descricao: string; onde: string };
/** Imagens de cada token do plano, na mesma ordem; várias = variações, usadas em rodízio. */
export type ImagemDeToken = { arquivo: string; larguraPx: number; alturaPx: number };
export function montarMapaGerado(entrada: {
  nome: string; descricao: string;
  fundo: FundoMontado;
  tokens: TokenDoPlano[];
  imagens: ImagemDeToken[][];
  aleatorio?: () => number;
  gerarId?: () => string;
}): { mapa: Mapa; avisos: string[] };
```

**Regras:**
- Um local: fundo `imagem` com a imagem de `leitura.arquivo`; grade = `leitura.grade`; ocupação e cômodos como estão.
- Dois locais: fundo `mosaico`. `leste`: o segundo à direita, os dois alinhados pelo topo; `sul`: embaixo, alinhados pela esquerda. A grade é a soma num lado e o maior no outro. A sobra vira `#` na ocupação. Os cômodos do segundo são deslocados, e nomes repetidos ganham o nome do local entre parênteses: `Sala (Porão)`.
- Soma acima de `GRADE_MAX` (100): só o primeiro local, com o aviso `Os dois locais juntos passam de 100 quadrados; usei só Igreja 13x26.`
- O mapa sai de `criarMapa` (nome do plano, `pxPorQuadrado` padrão) com `geracao: { descricao }`. Cada token entra com `garantirImagem` + `adicionarToken`, centro = canto + tamanho/2, `w = h = tamanho`, `categoria` e `descricao` do plano. Com quantidade maior que 1, os nomes ganham número: `Zumbi de Sangue 1`, `Zumbi de Sangue 2`. As variações se revezam entre os membros do grupo.
- Os avisos de `montarFundo` e de `posicionar` voltam juntos.

- [ ] **Passo 1: testes que falham**
- um local 13×26 → grade 13×26, fundo `imagem`;
- dois locais 10×8 e 6×12 em `leste` → grade 16×12; a parte 2 em `x = 10, y = 0`; as linhas 8 a 11 das colunas 0 a 9 são `#`; um cômodo do segundo em `x = 1` vira `x = 11`;
- os mesmos em `sul` → grade 10×20, parte 2 em `x = 0, y = 8`;
- 60 + 50 colunas em `leste` → só o primeiro, com o aviso;
- `montarMapaGerado` devolve um mapa que passa em `validarMapa`, com `geracao.descricao`, 3 tokens numerados e as variações em rodízio;
- nenhum token do mapa montado fica sobre `#` da ocupação montada.

- [ ] **Passo 2:** `npm test -- montar`. Esperado: FALHA.
- [ ] **Passo 3: implementar.**
- [ ] **Passo 4:** `npm test -- montar`. Esperado: PASSA.
- [ ] **Passo 5: commit**
```bash
git add src/gerador/montar.ts src/gerador/montar.test.ts
git commit -m "feat(gerador): montar o fundo, um local ou dois lado a lado, e o mapa povoado"
```

---

## Tarefa 6: O pedido à IA e a conferência do plano

**Files:**
- Create: `src/gerador/plano.ts`, `src/gerador/plano.test.ts`

**Interfaces:**
- Consumes: `leituraDoLocal` (Tarefa 1), `catalogoParaIa` (Tarefa 3), `TokenDoPlano` (Tarefa 5).
- Produces:
```ts
export type Candidato = { codigo: string; local: Local; leitura: LeituraMapa }; // codigo = L1, L2…
export const MAX_CANDIDATOS = 40;
export function escolherCandidatos(descricao: string, locais: Local[], leituras: Record<string, LeituraMapa>): Candidato[];
export function resumoDoCandidato(candidato: Candidato): string;
export const INSTRUCOES_PLANO: string;
export const ESQUEMA_PLANO_JSON: unknown;
export function montarPedidoPlano(descricao: string, povoar: boolean, candidatos: Candidato[], provedor: Provedor, modelo: string, conexao: Conexao): PedidoIa;
export type PlanoConferido = { nome: string; leituras: [LeituraMapa] | [LeituraMapa, LeituraMapa]; lado: 'leste' | 'sul'; tokens: (TokenDoPlano & { etiquetas: string[] })[]; avisos: string[] };
export function lerRespostaPlano(texto: string, candidatos: Candidato[], povoar: boolean): { plano: PlanoConferido } | { erro: string };
```

**Esquema da resposta** (`z.strictObject`, todos os campos obrigatórios, para o modo estrito dos provedores; o JSON Schema sai do mesmo `limparEsquema` de `leitura.ts`, que passa a ser exportado):
`nome: string`, `locais: string[]`, `lado: 'leste' | 'sul'`, `tokens: { nome, categoria (CATEGORIAS_TOKEN), quantidade: int, tamanho: int, descricao, onde, etiquetas: string[] }[]`.

**`INSTRUCOES_PLANO`** (texto exato):
```
Você monta cenas de RPG de terror investigativo (Ordem Paranormal) para um programa que põe peças num battlemap. Você recebe o pedido do mestre, os locais do banco dele e um catálogo de nomes. Responda só com o JSON pedido.
- nome: nome curto do mapa, em português.
- locais: o código (L1, L2…) do local que mais combina com o pedido. Dois códigos só se o pedido falar de dois lugares ligados (térreo e porão, casa e quintal).
- lado: onde fica o segundo local em relação ao primeiro, leste ou sul. Com um local só, use leste.
- tokens: as peças da cena. Use os nomes do catálogo quando servirem; senão, um nome curto em português. Não crie jogadores, a menos que o pedido peça.
  - categoria: jogador, npc, criatura ou item.
  - quantidade: quantas peças iguais, de 1 a 10.
  - tamanho: 1, 2 ou 3 quadrados de lado; só criaturas grandes passam de 1.
  - descricao: uma ou duas frases para o mestre, sem atributos nem ficha.
  - onde: o nome de um cômodo do local escolhido, como está na lista, ou "qualquer".
  - etiquetas: até 6 palavras em português, minúsculas, sem acento, para achar a imagem (zumbi, sangue, cultista…).
```

**Texto do pedido:** o pedido do mestre, depois `Locais:` com uma linha por candidato e depois o catálogo. Sem povoar, acrescenta `Não povoe: devolva tokens como lista vazia.`

**`resumoDoCandidato`:** `L1 | Igreja 13x26 | 13x26 | <descricao> | etiquetas: interior, igreja | comodos: Nave, Altar, Sacristia | passagens: sul`. Sem ocupação.

**Regras de `escolherCandidatos`:** só locais da biblioteca que têm leitura (`leituraDoLocal`). Nota = palavras da descrição (normalizadas, 3 letras ou mais) que começam alguma etiqueta ou aparecem na descrição, nos cômodos ou no nome do local. Ordem: nota, depois nome. No máximo 40. Códigos `L1`… na ordem final.

**Regras de `lerRespostaPlano`:**
- JSON inválido ou fora do esquema → erro, como em `lerRespostaLeitura`.
- Códigos que não existem são descartados (aviso); nenhum válido → erro `A IA não escolheu nenhum local do banco.`; mais de dois → os dois primeiros (aviso).
- `quantidade` vai para 1 a 10; `tamanho` para 1 a 3; no total, no máximo 40 tokens (o resto sai, com aviso). Token com nome vazio sai.
- Sem povoar, os tokens são ignorados.

- [ ] **Passo 1: testes que falham**
- `escolherCandidatos('porão com ritual', …)` põe primeiro o local com a etiqueta `porao`; ignora um local sem leitura; ignora uma leitura cujo local não está mais na biblioteca; nunca passa de 40;
- `montarPedidoPlano` tem `imagem: null`, o resumo de cada candidato e o catálogo, e o texto **não contém** nenhuma linha da ocupação;
- `ESQUEMA_PLANO_JSON` não tem `minimum`, `maximum` nem `$schema`;
- código inexistente é descartado com aviso; só códigos inexistentes → erro;
- `quantidade: 50` vira 10; `tamanho: 7` vira 3; 45 tokens viram 40 com aviso;
- `povoar = false` devolve `tokens: []` mesmo se a IA mandou tokens.

- [ ] **Passo 2:** `npm test -- plano`. Esperado: FALHA.
- [ ] **Passo 3: implementar.**
- [ ] **Passo 4:** `npm test -- plano leitura`. Esperado: PASSA.
- [ ] **Passo 5: commit**
```bash
git add src/gerador/plano.ts src/gerador/plano.test.ts src/gerador/leitura.ts
git commit -m "feat(gerador): pedido de texto à IA e conferência do plano"
```

---

## Tarefa 7: Token genérico

**Files:**
- Create: `src/gerador/tokenGenerico.ts`, `src/gerador/tokenGenerico.test.ts`
- Create: `src/platform/tokenGenerico.ts`
- Modify: `src/theme/tokens.css`
- Modify: `src-tauri/src/lib.rs`, `src-tauri/src/banco.rs`

**Interfaces:**
- Produces:
  - `inicialDoNome(nome: string): string` (primeira letra ou número, sem acento, maiúscula; sem nenhum, `?`).
  - `arquivoDoGenerico(categoria: CategoriaToken, inicial: string): string` → `criatura-z.png`; `?` vira `x`.
  - `COR_DO_GENERICO: Record<CategoriaToken, `--${string}`>` → `--cor-token-jogador`, `--cor-token-npc`, `--cor-token-criatura`, `--cor-token-item`.
  - `garantirTokenGenerico(categoria: CategoriaToken, nome: string): Promise<ImagemDeToken>` em `src/platform/tokenGenerico.ts`: desenha num `<canvas>` de 256 px (círculo na cor da categoria, borda `--cor-borda-controle`, inicial em `--cor-texto-primaria` com `--fonte-titulo`), manda o PNG ao Rust e devolve o caminho; guarda na memória o que já foi feito.
  - Comando Rust `salvar_token_generico(nome: String, png: Vec<u8>) -> Result<String, String>`, com a função testável `salvar_token_generico_em(pasta: &Path, nome: &str, png: &[u8]) -> Result<PathBuf, String>` em `banco.rs`. Pasta: `tokens-genericos/` ao lado de `banco.json`.

**Cores novas em `tokens.css`:** `--cor-token-jogador: #3f7fbf`, `--cor-token-npc: #8a8f5a`, `--cor-token-criatura: #a32a32`, `--cor-token-item: #c49a3a`.

- [ ] **Passo 1: testes que falham**
- TS: `inicialDoNome('Ébano')` → `E`; `inicialDoNome('  3 zumbis')` → `3`; `inicialDoNome('…')` → `?`; `arquivoDoGenerico('item', '?')` → `item-x.png`.
- Rust: `salvar_token_generico_em` grava e devolve o caminho; recusa nome fora de `^[a-z]+-[a-z0-9]\.png$` (por exemplo `../x.png`, `a.png`, `criatura-z.exe`); recusa PNG vazio; gravar de novo o mesmo nome substitui.

- [ ] **Passo 2:** `npm test -- tokenGenerico` e `cargo test token_generico`. Esperado: FALHA.
- [ ] **Passo 3: implementar** e registrar o comando em `lib.rs`.
- [ ] **Passo 4:** `npm test`, `cargo test`, `cargo clippy`. Esperado: tudo passa, sem avisos.
- [ ] **Passo 5: commit**
```bash
git add src/gerador/tokenGenerico.ts src/gerador/tokenGenerico.test.ts src/platform/tokenGenerico.ts src/theme/tokens.css src-tauri/src/lib.rs src-tauri/src/banco.rs
git commit -m "feat(gerador): token genérico com a cor da categoria e a inicial"
```

---

## Tarefa 8: A store que gera o mapa

**Files:**
- Create: `src/store/geradorStore.ts`, `src/store/geradorStore.test.ts`
- Modify: `src/platform/biblioteca.ts` (`ConfigIa.modelosGerar?: Partial<Record<Provedor, string>>`)
- Modify: `src/ia/conexao.ts`, `src/ia/conexao.test.ts`

**Interfaces:**
- Consumes: Tarefas 1 e 3 a 7; `pedirIa`, `situacaoAssinatura`, `recusaDoLogin`, `useCotaStore`, `useBibliotecaStore`, `useBancoStore`, `useMapaStore.abrirMapa`.
- Produces:
```ts
export function modeloParaGerar(ia: ConfigIa, provedor: Provedor): string | null; // em conexao.ts
type GeradorStore = {
  fase: 'parado' | 'pedindo' | 'montando';
  inicio: number | null;   // ms, para o cronômetro
  erro: string | null;
  gerar: (descricao: string, opcoes: { povoar: boolean; aceitaLoginDesconhecido?: boolean; aceitaCotaAlta?: boolean }) => Promise<boolean>; // true = mapa aberto
  cancelar: () => void;
};
```

**Regras:**
- `modeloParaGerar`: pela assinatura, `ia.modelosGerar[provedor]` ou `sonnet` (Claude) e `gemini-helium-low` (Gemini); pela chave, `modeloEmUso`.
- `gerar` recusa (com `erro`) sem provedor ou modelo, com uma leitura do banco em andamento (`Espere a leitura do banco terminar.`) e sem candidatos (`Nenhum local lido no banco. Leia alguns em Ler o banco.`).
- Pela assinatura: confere o login com `recusaDoLogin` e a cota com `useCotaStore.atualizar`; 100% recusa com o texto da cota; 90% ou mais sem `aceitaCotaAlta` recusa com `A cota está em 92%. Confirme para gerar mesmo assim.` Depois da resposta, `receber` a cota que veio.
- Monta o pedido (Tarefa 6), chama `pedirIa`, confere o plano, escolhe as imagens (Tarefa 3, com os itens de categoria `tokens` carregados e os favoritos, convertidas em `ImagemDeToken` com `arquivo = item.caminho`), usa `garantirTokenGenerico` para os que ficaram sem imagem (aviso `2 tokens sem imagem no banco ficaram com o token genérico.`), monta o mapa (Tarefa 5) e o abre com `abrirMapa`.
- Avisos do plano e da montagem saem num toast de sucesso: `Mapa gerado com 5 tokens.` mais os avisos, um por linha.
- `cancelar` invalida o pedido em andamento: a resposta que chegar depois é descartada e `gerar` devolve `false`.

- [ ] **Passo 1: testes que falham** (com `vi.mock` de `../platform/ia`, `../platform/tokenGenerico` e da cota, como em `bancoStore.test.ts`)
- `modeloParaGerar` cobre assinatura com e sem escolha e a chave;
- caminho feliz: um plano gravado com um local e um token vira um mapa aberto, com `geracao.descricao`;
- `cancelar` antes da resposta: nenhum mapa aberto, `fase` volta a `parado`;
- login `loginApi`: recusa sem chamar `pedirIa`;
- cota em 100%: recusa sem chamar `pedirIa`; em 92% sem `aceitaCotaAlta`: recusa; com `aceitaCotaAlta`: chama;
- erro da IA (`ErroIa`) vira `erro` com a mensagem dele;
- token sem imagem no banco chama `garantirTokenGenerico` com a categoria e o nome.

- [ ] **Passo 2:** `npm test -- geradorStore conexao`. Esperado: FALHA.
- [ ] **Passo 3: implementar.**
- [ ] **Passo 4:** `npm test`, `npx tsc --noEmit`, `npm run lint`. Esperado: tudo passa.
- [ ] **Passo 5: commit**
```bash
git add src/store/geradorStore.ts src/store/geradorStore.test.ts src/platform/biblioteca.ts src/ia/conexao.ts src/ia/conexao.test.ts
git commit -m "feat(gerador): gerar o mapa com uma chamada de texto e abrir no editor"
```

---

## Tarefa 9: Janela Gerar mapa (Ctrl+G) e "Gerar de novo"

**Files:**
- Create: `src/dialogs/GerarMapa.tsx`, `src/dialogs/GerarMapa.module.css`
- Modify: `src/store/uiStore.ts` (diálogo `{ tipo: 'gerarMapa'; descricao: string }`, `abrirGerarMapa(descricao?: string)`)
- Modify: `src/editor/comandos.ts`, `src/editor/comandos.test.ts`, `src/panels/BarraSuperior.tsx`, `src/App.tsx`

**Interfaces:**
- Consumes: `useGeradorStore` (Tarefa 8), `useLocais`, `leituraDoLocal`, `CotaDaAssinatura`, `modeloParaGerar`, `modelosDaAssinatura`.
- Produces: comandos `gerarMapa` (`Gerar mapa…`, `Ctrl+G`) e `gerarDeNovo` (`Gerar de novo`, sem atalho, desativado sem `mapa.geracao`), os dois por `protegerAlteracoes`. Menu IA: `[['gerarMapa', 'gerarDeNovo'], ['lerBanco'], ['configuracoesIa']]`.

**A janela:**
```
┌ Gerar mapa ──────────────────────────────────────────┐
│ Descreva a cena                                       │
│ ┌───────────────────────────────────────────────────┐ │
│ │ Porão de uma igreja. Um círculo ritual no centro, │ │
│ │ 3 zumbis de sangue e um cultista ferido.          │ │
│ └───────────────────────────────────────────────────┘ │
│ [x] Povoar com tokens                                 │
│ A IA escolhe entre os 3 locais lidos do banco.        │
│ Modelo  [Sonnet ▾]   (só pela assinatura)             │
│ Cota da sessão ▓▓▓░░░░ 34%                            │
│ Uma chamada de texto, sem imagem.                     │
│                                 [Cancelar] [Gerar mapa]│
└───────────────────────────────────────────────────────┘
```
- Sem IA conectada: o mesmo estado de Ler o banco, com "Abrir Configurações de IA".
- Sem local lido: EmptyState `Nenhum local lido` com o botão "Ler o banco".
- Pela chave: no lugar do seletor, `Usa <modelo> pela chave de API; cada pedido gasta da sua conta.`
- Cota em 90% ou mais: alerta e o botão vira "Gerar mesmo assim" (passa `aceitaCotaAlta`). Login desconhecido: o alerta e "Gerar mesmo assim", como em Ler o banco.
- Descrição vazia: botão desativado. Ctrl+Enter gera.
- Gerando: `Loading` com `Pedindo o plano à IA…` e um cronômetro; depois `Montando o mapa…`. "Cancelar" chama `cancelar` e fecha. Erro: ErrorState com a mensagem e "Tentar de novo".
- Ao terminar, a janela fecha e o toast aparece (Tarefa 8).

- [ ] **Passo 1: teste que falha** (`comandos.test.ts`): `gerarMapa` tem `Ctrl+G`; `gerarDeNovo` fica desativado sem `geracao` e ativo com ela.
- [ ] **Passo 2:** `npm test -- comandos`. Esperado: FALHA.
- [ ] **Passo 3: implementar** a janela (skills `frontend-design` e `design-system`), o diálogo, os comandos e o menu.
- [ ] **Passo 4:** `npm test`, `npx tsc --noEmit`, `npm run lint`. Esperado: tudo passa.
- [ ] **Passo 5: commit**
```bash
git add src/dialogs/GerarMapa.tsx src/dialogs/GerarMapa.module.css src/store/uiStore.ts src/editor/comandos.ts src/editor/comandos.test.ts src/panels/BarraSuperior.tsx src/App.tsx
git commit -m "feat(gerador): janela Gerar mapa e Gerar de novo"
```

---

## Tarefa 10: Rever leitura

**Files:**
- Create: `src/gerador/revisao.ts`, `src/gerador/revisao.test.ts`
- Create: `src/dialogs/ReverLeitura.tsx`, `src/dialogs/ReverLeitura.module.css`
- Modify: `src/gerador/leitura.ts` (`revisadoEm?: number` no `esquemaLeitura`)
- Modify: `src/store/bancoStore.ts`, `src/store/bancoStore.test.ts` (`revisarLeitura`)
- Modify: `src/store/uiStore.ts` (diálogo `{ tipo: 'reverLeitura'; localId: string }`)
- Modify: `src/panels/Biblioteca.tsx`, `src/panels/Biblioteca.module.css`, `src/panels/Miniatura.tsx`, `src/App.tsx`

**Interfaces:**
- Produces:
  - `pintar(ocupacao: string[], coluna: number, linha: number, valor: '.' | '#'): string[]` (fora da grade: igual).
  - `quadradoNoPonto(x: number, y: number, ladoPx: number, colunas: number, linhas: number): { coluna: number; linha: number } | null`.
  - `revisarLeitura(id: string, ocupacao: string[]): Promise<void>` na `bancoStore`: confere o tamanho, grava com `revisadoEm: Date.now()` e atualiza a memória.

**A tela:** janela grande com o mapa (a imagem de `leitura.arquivo`) encaixado na área, a grade por cima, os quadrados `#` com um véu vermelho (`--cor-primaria` com transparência) e os cômodos com contorno e nome. Clicar troca o quadrado; arrastar pinta com o valor que o primeiro quadrado ganhou. Ao lado: nome do local, descrição, etiquetas, quantos quadrados são livres e, se houver, o aviso de `nomeRecusado`. Botões: "Desfazer tudo" (volta ao que estava gravado), "Cancelar" e "Salvar".

**Onde abrir:** na aba Mapas da biblioteca, o mapa de um local lido ganha uma marca pequena "Lido" (com tooltip). Clique direito num mapa abre um `ContextMenu` com "Novo mapa com esta imagem" e "Rever leitura" (desativado se o local não foi lido).

- [ ] **Passo 1: testes que falham**
- `pintar` troca só o quadrado pedido e não muda o tamanho das linhas; fora da grade não muda nada;
- `quadradoNoPonto(150, 30, 100, 4, 3)` → `{ coluna: 1, linha: 0 }`; ponto fora → `null`;
- `revisarLeitura` grava com `revisadoEm` e recusa ocupação de outro tamanho, sem gravar;
- uma leitura antiga sem `revisadoEm` continua válida no `esquemaLeitura`.
- [ ] **Passo 2:** `npm test -- revisao bancoStore leitura`. Esperado: FALHA.
- [ ] **Passo 3: implementar** a lógica, a tela (skills `frontend-design` e `design-system`), a marca "Lido" e o menu.
- [ ] **Passo 4:** `npm test`, `npx tsc --noEmit`, `npm run lint`. Esperado: tudo passa.
- [ ] **Passo 5: commit**
```bash
git add src/gerador/revisao.ts src/gerador/revisao.test.ts src/dialogs/ReverLeitura.tsx src/dialogs/ReverLeitura.module.css src/gerador/leitura.ts src/store/bancoStore.ts src/store/bancoStore.test.ts src/store/uiStore.ts src/panels/Biblioteca.tsx src/panels/Biblioteca.module.css src/panels/Miniatura.tsx src/App.tsx
git commit -m "feat(banco): tela Rever leitura para corrigir a ocupação"
```

---

## Fechamento

- [ ] Rodar em paralelo `npx tsc --noEmit`, `npm run lint`, `npm test`, `cargo test` e `cargo clippy` (em `src-tauri/`). Esperado: tudo passa, sem avisos.
- [ ] Revisão final do ramo inteiro por um revisor novo, no modelo mais capaz.
- [ ] Conferir no app, pela tela (porta 9222, guardando e devolvendo `biblioteca.json` e `banco.json` do usuário): gerar um mapa com um local e outro com dois lado a lado, com a assinatura, e conferir que nenhum token caiu em parede.
- [ ] Marcar os itens da Etapa 8 em `docs/plano.md`, atualizar "Onde paramos" e passar ao usuário a lista numerada de testes no app.

**Pronto quando:** descrever uma cena gera um mapa povoado, sem token em parede, que dá para ajustar e desfazer.
