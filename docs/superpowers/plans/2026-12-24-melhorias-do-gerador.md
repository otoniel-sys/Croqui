# Melhorias do gerador: props no chão e tokens espalhados — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O mapa gerado sai com a cena montada. A IA escolhe props do banco do usuário (círculo ritual, sangue, velas, corpos, papéis), que o código põe nos cômodos certos. Os tokens de cada grupo ficam espalhados pelo cômodo, em vez de amontoados no centro.

**Architecture:** A mesma chamada de texto da Etapa 8 ganha um campo `props` no JSON e recebe um vocabulário curto do banco de props (até 15 palavras por pasta). O código escolhe a imagem de cada prop pelo nome e pelas etiquetas (`escolherImagens`, já existente), põe os props primeiro e só em quadrados livres. Props de chão (`piso: true`) deixam pisar em cima; os outros viram obstáculo para os tokens. Depois os tokens são postos com um sorteio que mantém distância entre eles e foge das paredes quando há espaço.

**Tech Stack:** React 19, TypeScript strict, Zustand, zod 4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-gerador-de-mapas-design.md`, seção "3. Gerar um mapa". Essa proposta deixava "espalhar props automaticamente" para depois. O usuário pediu esse recurso em 2026-12-24, depois de testar a Etapa 8: o prompt "sala de casa suja de terra, com um círculo de ritual com sangue e 3 zumbis de sangue" saiu com o círculo e o sangue como tokens genéricos e com os zumbis juntos no meio da sala.

## Global Constraints

- **Nenhuma dependência nova.**
- **Gasto:** continua **uma** chamada de texto, sem imagem. O vocabulário de props tem no máximo 15 palavras por pasta de primeiro nível. Escolher e posicionar props não usa IA.
- **Só ler** as pastas do usuário. Nenhum prop novo é criado nem gravado: um prop sem imagem no banco fica de fora, com aviso. Diferente dos tokens, prop não ganha genérico.
- **Nunca em parede nem fora do mapa:** props e tokens ficam só em quadrados `.`. Props não se sobrepõem entre si. Token pode ficar em cima de prop `piso`, nunca em cima dos outros props.
- **Tamanho do prop:** quem decide é a IA (`tamanho` = lado maior em quadrados, de 1 a 6). O código mantém a proporção da imagem, com lado mínimo de 0,5 quadrado. Ele não usa os pixels da imagem, porque o pack do usuário desenha 200 px por quadrado e o mapa usa 140.
- **Props na primeira camada do mapa** (`mapa.camadas[0]`); os tokens já ficam sempre acima dos props.
- **Mapas e leituras antigos continuam abrindo.** Nada muda no esquema do mapa.
- **Texto e visual:** português; `src/theme/tokens.css` e `src/components/ui/`, sem valor solto. Usar as skills `frontend-design` e `design-system` na Tarefa 4.
- **Git:** caminhos explícitos, nunca `git add -A`. Ramo `melhorias-do-gerador`, a partir do `main`.
- **Antes de fechar uma tarefa**, em paralelo: `npx tsc --noEmit`, `npm run lint`, `npm test`.

## Review Focus

1. **Nenhuma pasta de props importada:** a IA é avisada de que não há props, o interruptor "Decorar com props" fica desligado e desativado, com a explicação, e a geração funciona como hoje. Testes nas Tarefas 2 e 4.
2. **A IA pede um prop maior que o cômodo ou o mapa** (tamanho 6 num corredor de 2): o prop vai para o vizinho ou fica de fora com aviso, nunca pela metade fora da grade. Teste na Tarefa 3.
3. **Props que não são de chão ocupam o único espaço livre de um cômodo pequeno:** os tokens vão para o cômodo vizinho, com o aviso que já existe, e nunca ficam em cima do prop. Teste na Tarefa 3.
4. **Imagem de proporção extrema** (600×200 com `tamanho` 1): o lado menor nunca fica abaixo de 0,5 quadrado nem chega a zero, o que o esquema recusaria. Teste na Tarefa 2.
5. **Mesmo sorteio, mesmo mapa:** o espalhamento continua determinístico com o `aleatorio` injetado, e o teste "com o mesmo sorteio, o mesmo resultado" continua valendo para tokens e props. Teste na Tarefa 1.

---

## Tarefa 1: Espalhar os tokens e posicionar retângulos

**Files:**
- Modify: `src/gerador/posicionar.ts`, `src/gerador/montar.ts`
- Test: `src/gerador/posicionar.test.ts`, `src/gerador/montar.test.ts`

**Interfaces:**
- Produces (muda a forma, as Tarefas 3 e 4 usam):
  - `GrupoParaPosicionar = { chave: string; nome: string; quantidade: number; w: number; h: number; onde: string }` (`w` e `h` inteiros, em quadrados; troca o `tamanho`);
  - `Posicao = { chave: string; indice: number; x: number; y: number; w: number; h: number }`;
  - `posicionar(grupos, ocupacao, comodos, aleatorio?)` mantém a assinatura e os avisos atuais.

**Como espalhar** (substitui a âncora no centro):
- `ocupados`: centros de tudo o que já foi posto, de todos os grupos.
- Para cada membro, numa região: as `opcoes` são os lugares livres com o centro dentro da região, como hoje; quem tem folga (`comFolga`) vem primeiro.
- `espaco = sqrt(livresDaRegiao / quantidadeDoGrupo)`, onde `livresDaRegiao` é o número de quadrados `.` da região ainda não usados.
- Ficam as opções cuja distância ao `ocupado` mais perto é pelo menos `espaco`. Sem nenhuma, tenta de novo com `espaco × 0,75` até 3 vezes. Se ainda faltar, fica a opção com a maior distância.
- Entre as que sobrarem, as que não encostam em `#` (num anel de 1 quadrado em volta) têm preferência, quando existem.
- O sorteio final usa o `aleatorio`.

- [ ] **Step 1: Testes novos (falhando)** em `posicionar.test.ts`, com um sorteio fixo (`sorteio(seed)`, um LCG simples no próprio teste):
  - `'espalha o grupo pelo cômodo'`: cômodo vazio de 12×12 e 4 tokens de 1; a menor distância entre dois centros é ≥ 3.
  - `'foge da parede quando há espaço'`: sala de 10×10 com borda `#` e 3 tokens; nenhum token encosta num `#`, nem na diagonal.
  - `'posiciona retângulos sem sair da grade'`: um grupo `w: 3, h: 1` num cômodo de 4×4; o retângulo inteiro fica em `.`, dentro da grade.
  - Os testes que existem passam a usar `w`/`h` no lugar de `tamanho`. O teste "o grupo fica dentro do cômodo pedido, com folga entre eles" continua valendo.
- [ ] **Step 2:** `npx vitest run src/gerador/posicionar.test.ts`. Expected: FAIL nos 3 testes novos, porque hoje o grupo fica junto e `w`/`h` não existem.
- [ ] **Step 3:** implementar o espalhamento e a área `w × h` em `livre`, `comFolga`, `marcar` e `lugares`. A ordem passa a ser `w*h` maior primeiro e, no empate, `quantidade`. Em `montar.ts`, o grupo de token manda `w: t, h: t` e o token usa `posicao.w`.
- [ ] **Step 4:** `npx vitest run src/gerador`. Expected: PASS, montar incluído.
- [ ] **Step 5: Commit** `feat(gerador): tokens espalhados pelo cômodo, longe das paredes`.

## Tarefa 2: Props no plano da IA

**Files:**
- Create: `src/gerador/props.ts`, `src/gerador/props.test.ts`
- Modify: `src/gerador/plano.ts`, `src/gerador/plano.test.ts`

**Interfaces:**
- Produces:
  - `vocabularioDeProps(itens: ItemBiblioteca[]): string`, uma linha por pasta de primeiro nível (`Símbolos e Rituais: pentagrama, cruz, …`). Ele devolve `''` quando não há props;
  - `tamanhoDoProp(imagem: { larguraPx: number; alturaPx: number }, lado: number): { w: number; h: number }`;
  - `PropDoPlano = { nome: string; quantidade: number; tamanho: number; piso: boolean; onde: string; etiquetas: string[] }`, em `plano.ts`;
  - `PlanoConferido.props: PropDoPlano[]`;
  - `montarPedidoPlano(descricao, opcoes: { povoar: boolean; decorar: boolean }, candidatos, vocabulario: string, provedor, modelo, conexao)`: o `povoar` solto vira um objeto;
  - `lerRespostaPlano(texto, candidatos, opcoes: { povoar: boolean; decorar: boolean })`.

- [ ] **Step 1: Testes (falhando)** em `props.test.ts`:
  - `'vocabulário: uma linha por pasta, sem cores nem números'`: com itens em `Símbolos e Rituais/pentagrama_vermelho.png`, `Símbolos e Rituais/ap_cruz_azulclaro.png` e `Luzes/Tocha_Metal.png` (pasta raiz `C:/props`), as linhas são `Luzes: tocha, metal` e `Símbolos e Rituais: pentagrama, cruz`, em ordem alfabética de pasta. Cai toda palavra que começa por uma cor (`azul`, `verde`, `vermelh`, `amarel`, `branc`, `pret`, `rox`, `ros`, `cinz`, `marrom`, `laranj`, `larani`, `dourad`, `prat`), toda palavra com dígito e `ap`.
  - `'vocabulário: no máximo 15 palavras por pasta, as mais frequentes'`.
  - `'vocabulário: imagem solta na raiz vai para "Outros"'`; sem props, devolve `''`.
  - `'tamanho: o lado maior é o pedido e a proporção se mantém'`: 400×600 com lado 3 dá `{ w: 2, h: 3 }`.
  - `'tamanho: o lado menor nunca fica abaixo de 0,5'`: 600×200 com lado 1 dá `{ w: 1, h: 0.5 }`.
  - Em `plano.test.ts`:
    - `'props: quantidade, tamanho e total limitados'`: no máximo 10 por prop, 30 no total, tamanho de 1 a 6, com aviso quando corta;
    - `'sem decorar, os props vêm vazios'`;
    - `'o pedido leva o vocabulário, ou avisa que não há props'`: com `''`, o texto diz "Sem props no banco: devolva props como lista vazia.".
- [ ] **Step 2:** `npx vitest run src/gerador/props.test.ts src/gerador/plano.test.ts`. Expected: FAIL (o módulo `props.ts` e o campo `props` não existem).
- [ ] **Step 3:** implementar.
  - O esquema da resposta ganha `props: z.array(z.strictObject({ nome, quantidade: z.int(), tamanho: z.int(), piso: z.boolean(), onde, etiquetas }))`.
  - As `INSTRUCOES_PLANO` ganham este trecho, exato:
    ```
    - props: objetos postos no chão do battlemap, escolhidos pelo vocabulário de props. O battlemap já tem a mobília desenhada: prefira o que dá clima à cena (sangue, símbolos, velas, corpos, papéis, itens) e só ponha móveis se o pedido pedir.
      - quantidade: de 1 a 10.
      - tamanho: o lado maior em quadrados, de 1 a 6 (vela 1, corpo 2, círculo ritual 3).
      - piso: true se dá para pisar em cima (sangue, tapete, círculo, papéis); false se é obstáculo (mesa, caixão, estátua).
      - onde: o nome de um cômodo do local escolhido, como está na lista, ou "qualquer".
      - etiquetas: até 6 palavras do vocabulário, minúsculas, sem acento.
    ```
  - Sem decorar, o pedido acrescenta "Não decore: devolva props como lista vazia.".
- [ ] **Step 4:** `npx vitest run src/gerador`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(gerador): a IA pede props do banco do usuário`.

## Tarefa 3: Montar os props no mapa

**Files:**
- Modify: `src/gerador/montar.ts`, `src/gerador/montar.test.ts`

**Interfaces:**
- Consumes: `posicionar` com `w`/`h` (Tarefa 1); `PropDoPlano` e `tamanhoDoProp` (Tarefa 2).
- Produces: `montarMapaGerado({ …, props: PropDoPlano[]; imagensProps: ImagemDeToken[][] })`. O resultado continua `{ mapa, avisos }`.

**Ordem:**
1. Posicionar os props na `fundo.ocupacao`. Cada grupo tem `w = ceil(tamanho.w)` e `h = ceil(tamanho.h)`, calculados pela primeira imagem do grupo; o grupo sem imagem não entra.
2. Gerar a ocupação dos tokens: a do fundo, com `#` na área dos props que têm `piso: false`.
3. Posicionar os tokens nela, como hoje.
4. Cada prop entra com `adicionarProp`, na camada `mapa.camadas[0]`, centrado na sua área, com o nome numerado quando `quantidade > 1` (como os tokens) e as variações em rodízio.

- [ ] **Step 1: Testes (falhando):**
  - `'props entram na primeira camada, dentro do cômodo e sem parede'`;
  - `'token pode ficar em cima de prop de piso, nunca em cima de obstáculo'`: sala de 3×3 com um prop `piso: false` de 3, e o token vai para o vizinho, com aviso. Com `piso: true`, o token fica na sala;
  - `'prop maior que o mapa fica de fora com aviso'`;
  - `'o mapa gerado com props continua válido'` (`validarMapa`).
- [ ] **Step 2:** `npx vitest run src/gerador/montar.test.ts`. Expected: FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npx vitest run src/gerador`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(gerador): props do banco postos no mapa gerado`.

## Tarefa 4: Gerar com props (store e janela)

**Files:**
- Modify: `src/store/geradorStore.ts`, `src/store/geradorStore.test.ts`, `src/dialogs/GerarMapa.tsx`

**Interfaces:**
- Consumes: Tarefas 2 e 3.
- Produces: `OpcoesGerar.decorar: boolean`.

- [ ] **Step 1: Testes (falhando)** em `geradorStore.test.ts`, com o `pedirIa` falso que o arquivo já usa:
  - `'decora com os props do banco e avisa os que não acharam imagem'`: o mapa aberto tem os props, e o toast diz "Mapa gerado com 3 tokens e 2 props." mais "1 prop sem imagem no banco ficou de fora: Vela negra.";
  - `'sem pasta de props, o pedido avisa a IA e o mapa sai sem props'`.
- [ ] **Step 2:** `npx vitest run src/store/geradorStore.test.ts`. Expected: FAIL.
- [ ] **Step 3:** implementar na store.
  - Ela pega os itens `props`, monta o `vocabularioDeProps`, escolhe as imagens de cada prop com `escolherImagens(prop, itensProps, favoritos)` e manda tudo para `montarMapaGerado`.
  - O toast conta tokens e props: "Mapa gerado com N tokens e M props." O "e M props" só aparece com `M > 0`, e a forma no singular segue o `contar`.
- [ ] **Step 4:** a janela, com as skills `frontend-design` e `design-system`.
  - Ela ganha o Toggle "Decorar com props", embaixo de "Povoar com tokens", ligado por padrão.
  - Sem nenhum prop na biblioteca, ele fica desligado e desativado, com a dica "Importe uma pasta de props na biblioteca para decorar.".
- [ ] **Step 5:** em paralelo, `npx tsc --noEmit`, `npm run lint` e `npm test`. Expected: tudo limpo.
- [ ] **Step 6: Commit** `feat(gerador): gerar com props e interruptor Decorar com props`.

## Fechamento

- [ ] Revisão do ramo inteiro por um revisor novo (Opus), com este Review Focus.
- [ ] Em `docs/plano.md`, acrescentar à Etapa 8 a linha "[x] Props do banco no mapa gerado e tokens espalhados (2026-12-24)" e atualizar "Onde paramos".
- [ ] Abrir o app para o teste do usuário, com uma lista numerada que inclua o mesmo prompt do teste de 2026-12-24.
- [ ] Juntar no `main` e enviar só com o OK do usuário.

**Fica de fora:**
- rotação sorteada dos props;
- props "perto de" um token ou de outro prop (zumbis em volta do círculo);
- uma configuração de "px por quadrado" do pack de props para arrastar props à mão no tamanho certo. Hoje, arrastar à mão usa os 140 px do mapa e deixa os props deste pack 1,43 vez maiores. Vale anotar para depois.
