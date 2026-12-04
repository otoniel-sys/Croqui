# Etapa 5 — Objetos no mapa: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:executing-plans (ou subagent-driven-development) para executar tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** levar tokens e props da biblioteca para o mapa e editá-los. É possível selecionar, mover com encaixe, girar, redimensionar, duplicar, excluir e ordenar, e os painéis Propriedades e Camadas funcionam. Tudo pode ser desfeito.

**Arquitetura:**
- As regras ficam em funções puras e testadas:
  - colocar imagem, em `src/model/colocar.ts`;
  - seleção, arraste, transformação e ordem de desenho, em `src/editor/objetos.ts`;
  - categoria do token, em `src/biblioteca/itens.ts`.
- Toda mudança passa pelo `mapaStore`. Um gesto contínuo (arrastar) usa prévia e vira um passo só no histórico.
- A seleção e a camada ativa ficam no `editorStore`, que é estado de tela. Ids que deixaram de existir (por exemplo, depois de desfazer) são filtrados na leitura.
- O Konva desenha os objetos, e um `Transformer` faz girar e redimensionar.

**Tecnologia:** React 19, TypeScript strict, Konva/react-konva, Zustand, Vitest.

**Spec:** `docs/plano.md`, nas seções "Decisões", "Modelo de dados", "Atalhos", "Cuidados técnicos" e "Etapa 5". A direção geral está em `docs/superpowers/specs/2026-12-04-gerador-de-mapas-design.md`.

## Regras gerais

- **Medidas em quadrados, com o centro como referência.**
  - Na tela, multiplicar por `pxPorQuadrado`.
  - No Konva, usar `offset` igual a metade do tamanho, para girar em volta do centro.
- **Encaixe:** `encaixar()` de `src/model/encaixe.ts`. Segurar **Alt** enquanto arrasta ou solta desliga o encaixe.
- **Ordem de desenho:**
  - props primeiro, pela ordem das camadas (de baixo para cima) e, dentro de cada camada, pela ordem da lista;
  - tokens sempre por cima.
  - Camada oculta não aparece. Camada travada aparece, mas os objetos dela não podem ser selecionados.
- **Histórico:**
  - Arrastar vira um passo, com `previa` a cada movimento e `confirmarPrevia` ao soltar. **Esc** durante o arraste cancela (`cancelarPrevia`).
  - Girar ou redimensionar com o Transformer vira um passo, gravado ao soltar.
  - Cada campo do painel Propriedades vira um passo ao confirmar.
- **Konva:** depois de redimensionar, converter `scaleX`/`scaleY` em `w`/`h` e voltar a escala para 1.
- **Tamanho:** `TAMANHO_MINIMO` é 0,1, já garantido por `atualizarObjetos`.
- **Desenho:** nada de valor solto. As cores do Konva vêm de `corDoTema` (`--cor-selecao` para a seleção, `--cor-imagem-faltando` para imagem que não abre). Os painéis usam os componentes de `src/components/ui/`.
- **Confirmação:** nenhuma ação desta etapa pede confirmação, porque todas têm desfazer (regra da skill design-system).
- **Dependências:** nenhuma nova.
- **Texto:** tudo em português.
- **Verificação:** antes de cada commit, rodar `npx tsc --noEmit`, `npm run lint` e `npx vitest run`.

## Pontos de atenção na revisão

1. **Desfazer depois de excluir ou duplicar, com objetos selecionados:** a seleção não pode apontar para ids que sumiram. Os comandos ignoram esses ids, e o Transformer não pode quebrar. (Teste na Tarefa 2: `selecaoValida`.)
2. **Soltar uma imagem fora do mapa, ou com a camada ativa travada ou oculta:**
   - Fora do mapa, o objeto entra encaixado na borda mais próxima, dentro do mapa.
   - Com a camada travada ou oculta, aparece um aviso e nada entra.
   (Teste na Tarefa 1: `colocarImagem` limita o centro ao mapa.)
3. **A mesma imagem solta duas vezes:** aparece uma vez só em `mapa.imagens`. (Teste na Tarefa 1.)
4. **Excluir a camada ativa:** a camada ativa passa a ser a de cima. Excluir a última camada é ignorado, como o modelo já garante. (Teste na Tarefa 2: `camadaAtivaValida`.)
5. **Atalhos enquanto digita no painel Propriedades:** Del, R e as setas não mexem no mapa. Isso já é garantido por `atalhosBloqueados` e só precisa ser conferido na Tarefa 8.

---

### Task 1: colocar uma imagem no mapa (modelo)

**Arquivos:**
- Criar: `src/model/colocar.ts`
- Teste: `src/model/colocar.test.ts`

**Interfaces:**
- Consome: `novoProp`, `novoToken` e `gerarId` (de `criar.ts`); `adicionarImagem`, `adicionarProp` e `adicionarToken` (de `operacoes.ts`); `encaixar` (de `encaixe.ts`).
- Produz:
  - `type PedidoImagem = { arquivo: string; larguraPx: number; alturaPx: number }`
  - `type OpcoesColocar = { como: 'prop'; camadaId: string } | { como: 'token'; categoria: CategoriaToken }`
  - `garantirImagem(mapa: Mapa, pedido: PedidoImagem, gerarId?: () => string): { mapa: Mapa; imagemId: string }`: reaproveita a imagem que já tem o mesmo `arquivo`.
  - `colocarImagem(mapa: Mapa, pedido: PedidoImagem, centro: { x: number; y: number }, opcoes: OpcoesColocar & { encaixar: boolean }, gerarId?: () => string): { mapa: Mapa; id: string | null }`:
    1. limita o centro para o objeto caber inteiro no mapa (x de `w/2` a `colunas − w/2`; y de `h/2` a `linhas − h/2`);
    2. encaixa, se `encaixar` for verdadeiro;
    3. adiciona o objeto.
    Devolve `id: null` (e o mesmo mapa) se a camada não existir.

- [ ] **Passo 1: testes que falham** (com `mapaDeExemplo()` e um `gerarId` de contador):
  - `garantirImagem` com um arquivo novo acrescenta a imagem. Com `'C:/mapas/barril.png'`, devolve `imagemId: 'img1'` e o mesmo mapa (`toBe`).
  - `colocarImagem` como token no centro `{x: 3.2, y: 2.9}`, com `encaixar: true`: token em `x 3.5, y 2.5`, `w 1, h 1`, com a categoria pedida e nome `'Zumbi'` (de `'C:/t/Zumbi.png'`).
  - Como prop na camada `'c2'`, com uma imagem de 280×140 px: `w 2, h 1`, `camadaId 'c2'`, e o prop fica no fim de `mapa.props`.
  - Com `encaixar: false`, o centro fica exatamente o pedido.
  - O centro `{x: -4, y: 99}` num mapa de 10×8 vira um token dentro do mapa: com encaixe, `x 0.5, y 7.5`.
  - Uma camada inexistente devolve `{ mapa: <o mesmo>, id: null }`.
  - Soltar a mesma imagem duas vezes deixa uma entrada só em `imagens` e cria dois objetos.
- [ ] **Passo 2:** `npx vitest run src/model/colocar.test.ts` deve FALHAR, porque o módulo ainda não existe.
- [ ] **Passo 3:** implementar `src/model/colocar.ts`.
- [ ] **Passo 4:** a suíte inteira deve PASSAR.
- [ ] **Passo 5:** commit `feat(mapa): colocar imagem da biblioteca como token ou prop`.

### Task 2: regras do editor (seleção, arraste, transformação, ordem) e categoria do token

**Arquivos:**
- Criar: `src/editor/objetos.ts`, `src/editor/objetos.test.ts`
- Modificar: `src/biblioteca/itens.ts` e `itens.test.ts`

**Interfaces:**
- Produz, em `objetos.ts`:
  - `selecionaveis(mapa: Mapa): ReadonlySet<string>`: tokens, mais props de camadas visíveis e destravadas.
  - `selecaoValida(mapa: Mapa, selecao: readonly string[]): string[]`: mantém a ordem e tira os ids que não são selecionáveis.
  - `clicarObjeto(selecao: readonly string[], id: string, somar: boolean): string[]`:
    - sem Shift: se o id já está selecionado, mantém a seleção (para arrastar o grupo); senão, vira `[id]`;
    - com Shift: liga ou desliga o id.
  - `deslocamentoDoArraste(objeto: Caixa, novoCentro: Ponto, encaixarNaGrade: boolean): { dx: number; dy: number }`: diferença entre o centro novo (encaixado ou não) e o original.
  - `mudancaDaTransformacao(objeto: Caixa, no: { x: number; y: number; rotacao: number; escalaX: number; escalaY: number }, pxPorQuadrado: number, encaixarNaGrade: boolean): MudancaObjeto`:
    - `w = objeto.w * |escalaX|`, `h = objeto.h * |escalaY|`;
    - centro = `no.x / px`, `no.y / px`, encaixado se pedido;
    - rotação normalizada.
  - `propsEmOrdem(mapa: Mapa): Prop[]`: só camadas visíveis, de baixo para cima e na ordem da lista.
  - `camadaAtivaValida(mapa: Mapa, id: string | null): string`: o id, se ele existir; senão, a camada de cima.
  - Tipo `Caixa = { x; y; w; h; rotacao }` exportado; `Ponto` vem de `src/editor/camera.ts`.
- Produz, em `itens.ts`: `categoriaDoToken(etiquetas: readonly string[]): CategoriaToken`. A primeira etiqueta que bater decide:
  - `jogador`, `jogadores`, `player`, `players`, `pc`, `pcs`, `agente`, `agentes` → `jogador`;
  - `npc`, `npcs` → `npc`;
  - `criatura`, `criaturas`, `monstro`, `monstros`, `creature`, `creatures`, `monster`, `monsters` → `criatura`;
  - `item`, `itens`, `items`, `objeto`, `objetos` → `item`;
  - sem nenhuma, → `npc`.

- [ ] **Passo 1: testes que falham** (com `mapaDeExemplo()`):
  - `selecionaveis` inclui `p1`, `p2`, `p3`, `t1` e `t2`, e não inclui `n1`. Com `c1` travada, `p1` e `p3` saem. Com `c2` oculta, `p2` sai.
  - `selecaoValida(mapa, ['x', 't1', 'p1'])` dá `['t1', 'p1']`.
  - `clicarObjeto(['a','b'], 'a', false)` dá `['a','b']`. `clicarObjeto(['a'], 'c', false)` dá `['c']`. `clicarObjeto(['a','b'], 'a', true)` dá `['b']`. `clicarObjeto(['a'], 'c', true)` dá `['a','c']`.
  - `deslocamentoDoArraste({x:1.5,y:1.5,w:1,h:1,rotacao:0}, {x:3.2,y:1.4}, true)` dá `{dx:2, dy:0}`. Sem encaixe, dá `{dx:1.7, dy:-0.1}` (comparar com `toBeCloseTo`).
  - `mudancaDaTransformacao` de `{x:4,y:3.5,w:2,h:1,rotacao:0}` com `{x:560, y:490, rotacao:-90, escalaX:1.5, escalaY:2}`, `px` 140 e sem encaixe dá `{x:4, y:3.5, w:3, h:2, rotacao:270}`.
  - `propsEmOrdem` dá `['p1','p3','p2']`. Com `c1` movida para cima, dá `['p2','p1','p3']`. Com `c2` oculta, dá `['p1','p3']`.
  - `camadaAtivaValida(mapa, 'zz')` dá `'c2'`. `camadaAtivaValida(mapa, 'c1')` dá `'c1'`.
  - `categoriaDoToken(['criaturas','zumbi'])` dá `'criatura'`. `categoriaDoToken(['agentes'])` dá `'jogador'`. `categoriaDoToken(['cultista'])` dá `'npc'`.
- [ ] **Passo 2:** os testes devem FALHAR.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** a suíte deve PASSAR.
- [ ] **Passo 5:** commit `feat(editor): regras de seleção, arraste e transformação`.

### Task 3: stores e comandos de edição

**Arquivos:**
- Modificar: `src/store/mapaStore.ts`, `src/store/editorStore.ts`, `src/editor/comandos.ts` e `src/editor/atalho.ts` (apelido `esc`)
- Teste: `src/store/mapaStore.test.ts`, `src/editor/comandos.test.ts` e `src/editor/atalho.test.ts`

**Interfaces:**
- Produz, em `mapaStore`:
  - `previa(operacao: (base: Mapa) => Mapa): void`: aplica a operação ao estado **de antes da prévia** (ou ao atual, se não houver prévia) e mostra o resultado sem gravar.
  - `confirmarPrevia(): void`
  - `cancelarPrevia(): void`
- Produz, em `editorStore`:
  - `selecao: string[]`, `selecionar(ids: string[]): void`
  - `camadaAtiva: string | null`, `definirCamadaAtiva(id: string): void`
  - `encaixeDesligado: boolean`, atualizado pela tecla Alt no Canvas (Tarefa 4).
- Produz, em `comandos.ts`, comandos que passam a funcionar e atuam sobre `selecaoValida(mapa, selecao)`:
  - `desfazer`, `refazer`, `duplicar` (seleciona as cópias), `excluir` (limpa a seleção);
  - `girarDireita` (+90) e `girarEsquerda` (−90);
  - `paraFrente` e `paraTras`;
  - comando novo `limparSelecao`, com o rótulo "Limpar seleção" e atalho `Esc`. Se houver prévia, ele a cancela; senão, esvazia a seleção.
  - Sem mapa aberto ou sem seleção, os comandos não fazem nada.
- Produz, em `atalho.ts`: o apelido `esc` → `escape`.

- [ ] **Passo 1: testes que falham:**
  - `mapaStore`:
    - duas `previa((base) => moverObjetos(base, ['t1'], 1, 0))` seguidas deixam `t1` em `x 6.5`, e não em `7.5`, porque a base é a de antes da prévia;
    - `confirmarPrevia` e depois `desfazer` voltam a `5.5`;
    - `cancelarPrevia` volta a `5.5` sem gravar passo.
  - `comandos`:
    - com `abrirMapa(mapaDeExemplo())` e `selecionar(['t1','sumiu'])`, `COMANDOS.girarDireita.executar()` deixa `t1.rotacao` em 90;
    - `duplicar` deixa a seleção com 1 id novo;
    - `excluir` tira `t1` e esvazia a seleção;
    - `desfazer` devolve `t1`.
  - `atalho`: `combinaAtalho({ key: 'Escape', … }, 'Esc')` é verdadeiro.
- [ ] **Passo 2:** os testes devem FALHAR.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** a suíte deve PASSAR.
- [ ] **Passo 5:** commit `feat(editor): seleção, prévia e comandos de edição`.

### Task 4: objetos no canvas (desenhar, selecionar, arrastar, girar e redimensionar)

**Arquivos:**
- Criar: `src/editor/CamadaObjetos.tsx`
- Modificar: `src/editor/Canvas.tsx`

**Interfaces:** consome as Tarefas 2 e 3. Produz `CamadaObjetos({ mapa, espaco }: { mapa: Mapa; espaco: boolean })`, desenhada dentro do `Group` da câmera, entre o fundo e a grade.

- [ ] **Passo 1: implementar.**
  - **Desenho:**
    - Cada objeto é um `Image` do Konva, com `useImagem`, posição e tamanho em px, `offset` no centro e `rotation`.
    - Imagem que não abre vira um `Rect` com `--cor-imagem-faltando`.
    - Props saem de `propsEmOrdem`; os tokens vêm por cima.
    - A seleção usa um `Transformer` com `borderStroke` e `anchorStroke` de `--cor-selecao` e com `rotationSnaps` de `[0, 90, 180, 270]`.
    - O Transformer fica preso aos nós de `selecaoValida`. O tamanho mínimo das alças é de 0,1 quadrado, usando `boundBoxFunc`.
  - **Clique:** num objeto selecionável, chama `selecionar(clicarObjeto(...))`, somando com Shift. Clique no vazio (o alvo é o Stage) limpa a seleção. Objetos não selecionáveis têm `listening={false}`.
  - **Arrastar:**
    - Só um objeto selecionado arrasta, e nada arrasta com espaço apertado.
    - No `dragstart`, guardar o centro original.
    - No `dragmove`, calcular `deslocamentoDoArraste(..., !evento.evt.altKey)`, levar o nó para o centro encaixado e chamar `previa((base) => moverObjetos(base, selecao, dx, dy))`.
    - No `dragend`, chamar `confirmarPrevia()`.
  - **Transformar:** no `transformend`, para cada nó, montar `mudancaDaTransformacao(...)`, voltar a escala do nó para 1 e chamar `alterar((m) => atualizarObjetos(m, mudancas))`. O encaixe só vale se Alt estiver solto.
  - **Cursor:** sobre um objeto selecionável, mostrar `move` pelo `data-cursor` já existente; acrescentar o valor `objeto` no CSS.
- [ ] **Passo 2:** rodar `npx tsc --noEmit`, `npm run lint` e `npx vitest run`.
- [ ] **Passo 3:** commit `feat(editor): desenhar, selecionar, arrastar e transformar objetos`.

### Task 5: arrastar da biblioteca para o mapa

**Arquivos:** modificar `src/panels/Miniatura.tsx`, `src/panels/Biblioteca.tsx` e `src/editor/Canvas.tsx`.

**Interfaces:**
- Produz o tipo de arraste `'application/x-croqui-imagem'`, com o JSON `{ arquivo, larguraPx, alturaPx, categoria: Categoria, etiquetas: string[] }`. O tipo e a função `lerArraste(dados: DataTransfer): ArrasteImagem | null` ficam em `src/editor/arraste.ts`, com um teste de que um JSON inválido dá `null`.
- Consome `colocarImagem` (Tarefa 1), `categoriaDoToken` (Tarefa 2) e `camadaAtivaValida` (Tarefa 2).

- [ ] **Passo 1:** teste de `lerArraste`: com JSON válido devolve o objeto; com texto qualquer ou sem os campos, devolve `null`. Ver o teste FALHAR.
- [ ] **Passo 2: implementar.**
  - **Miniatura:** nas abas Tokens e Props, a miniatura ganha `draggable` e preenche o `dataTransfer`. Na aba Mapas, o clique continua abrindo o Novo mapa e não há arraste.
  - **Canvas:**
    - `onDragOver` aceita o tipo de arraste.
    - `onDrop` converte o ponto em quadrados (`telaParaMapa ÷ pxPorQuadrado`).
    - Token: usa `categoriaDoToken(etiquetas)`. Prop: vai para a camada ativa válida.
    - Se a camada estiver travada ou oculta, mostrar o aviso `A camada "<nome>" está travada ou oculta. Escolha outra no painel Camadas.` e não colocar nada.
    - Senão, `alterar` com `colocarImagem` e selecionar o objeto novo. Alt solto encaixa.
  - **Sem mapa aberto:** o `CanvasVazio` não aceita o arraste.
- [ ] **Passo 3:** a suíte deve PASSAR. Commit `feat(editor): arrastar tokens e props da biblioteca para o mapa`.

### Task 6: painel Propriedades

**Arquivos:** modificar `src/panels/Propriedades.tsx`; criar `src/panels/Propriedades.module.css`, se precisar.

**Interfaces:** consome `selecaoValida`, `atualizarObjetos` e `moverParaCamada`.

- [ ] **Passo 1: implementar.**
  - **Nada selecionado:** o EmptyState atual.
  - **Um objeto:**
    - `Input` Nome;
    - `NumberInput` para X, Y, Largura e Altura (em quadrados, com passo 0,5 e mínimo 0,1);
    - `NumberInput` para Rotação (passo 90, de 0 a 359);
    - num token: `Select` Categoria (Jogador, NPC, Criatura, Item) e Descrição (`Input`);
    - num prop: `Select` Camada.
    - Cada mudança é um `alterar`, ou seja, um passo.
    - O Nome é gravado ao sair do campo ou com Enter, não a cada letra.
  - **Vários objetos:** o texto "N objetos selecionados" e os botões dos comandos girar, duplicar, excluir e ordem, reaproveitando os `COMANDOS`.
- [ ] **Passo 2:** a suíte deve PASSAR. Commit `feat(paineis): propriedades do objeto selecionado`.

### Task 7: painel Camadas

**Arquivos:** modificar `src/panels/Camadas.tsx`; criar `src/panels/Camadas.module.css`.

**Interfaces:** consome `adicionarCamada`, `atualizarCamada`, `moverCamada`, `excluirCamada`, `novaCamada`, `camadaAtivaValida` e `definirCamadaAtiva`.

- [ ] **Passo 1: implementar.**
  - **Sem mapa:** o EmptyState atual.
  - **Lista:** as camadas ficam de cima para baixo (a última do array aparece primeiro). A camada ativa fica destacada com `aria-current`, e clicar numa linha a torna ativa.
  - **Ações de cada linha:**
    - `IconButton` Mostrar/Ocultar (Eye / EyeOff);
    - Travar/Destravar (Lock / Unlock);
    - Subir/Descer (ChevronUp / ChevronDown, desativado nas pontas);
    - Excluir (Trash2, desativado se for a única camada).
  - **Renomear:** duplo clique no nome abre um `Input`, que grava com Enter ou ao sair e cancela com Esc.
  - **Camada nova:** o `IconButton` Nova camada (Plus) fica nas ações do Panel. A camada nova se chama `Camada N` e vira a ativa.
  - **Linha fixa "Tokens":** fica no topo, como texto suave "Tokens ficam sempre por cima", sem ações.
- [ ] **Passo 2:** a suíte deve PASSAR. Commit `feat(paineis): camadas`.

### Task 8: teste no app e fechamento da etapa

- [ ] **Passo 1:** com `npm run tauri dev` (porta 1420 livre), o usuário confere:
  - arrastar 2 tokens e 2 props da biblioteca de teste;
  - mover com encaixe e com Alt;
  - selecionar com Shift;
  - girar com R e com a alça;
  - redimensionar;
  - duplicar, excluir e usar `[` e `]`;
  - mexer nas propriedades;
  - criar, renomear, ocultar, travar, reordenar e excluir camadas;
  - desfazer e refazer cada uma dessas ações;
  - Del e R dentro de um campo não mexem no mapa.
- [ ] **Passo 2:** marcar a Etapa 5 no `docs/plano.md`, atualizar "Onde paramos" (o próximo é a Etapa 6), rodar a revisão final do ramo e fazer o commit.
