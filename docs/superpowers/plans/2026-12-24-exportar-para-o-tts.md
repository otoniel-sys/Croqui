# Exportar para o TTS — Plano de implementação (Etapa 9)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Com o mapa aberto, "Enviar ao TTS" (Ctrl+E) grava um Saved Object na pasta do Tabletop Simulator. Ele traz o fundo e os props achatados numa imagem só, como tile travado do tamanho exato da grade, e cada token como objeto separado e móvel, no quadrado certo, com nome e descrição. As imagens vão para o Supabase, porque no multiplayer o TTS dos jogadores só carrega imagens por link.

**Architecture:**
- **Formato do TTS:** função pura em `src/export/tts.ts`, com os campos copiados dos Saved Objects reais do usuário e testada.
- **Achatar o mapa:** é desenhado num canvas do WebView (fundo, props e grade opcional) e sai como imagem.
- **Envio e gravação:** quem envia as imagens ao Supabase é o Rust, com a chave secreta guardada no cofre do Windows; quem grava o `.json` e a miniatura `.png` em `Saved Objects/Croqui/` também é o Rust.
- **Medidas do TTS:** o tamanho de um tile e de um token em escala 1, o lado da rotação e a orientação da imagem não estão nos arquivos de exemplo. Uma tarefa de calibração mede isso com o usuário no TTS antes da exportação de verdade.

**Tech Stack:** Tauri 2, Rust (`reqwest`, `keyring`, `image`, já no projeto), React 19, TypeScript strict, Zustand, zod 4, Vitest, cargo test.

**Spec:** `CLAUDE.md` ("Exportação para o TTS"), seção "5. Exportar com ou sem grade" de `docs/superpowers/specs/2026-12-04-gerador-de-mapas-design.md` e a Etapa 9 de `docs/plano.md`.

## O que já se sabe (dos arquivos reais do usuário, lidos com o OK dele em 2026-12-24)

| Objeto | Arquivo (a partir de `Saves/`) | Campos que importam |
|---|---|---|
| Embalagem do Saved Object | `Saved Objects/Altar final.json` | `SaveName`, `Date`, `VersionNumber`, `GameMode`, `GameType`, `GameComplexity` (`""`), `Tags: []`, `Gravity: 0.5`, `PlayArea: 0.5`, `Table`, `Sky`, `Note` (`""`), `TabStates: {}`, `LuaScript`, `LuaScriptState`, `XmlUI` (`""`) e `ObjectStates: [...]` |
| `Custom_Tile` | `Saved Objects/Kit SODTL.json` | `CustomImage: { ImageURL, ImageSecondaryURL, ImageScalar: 1, WidthScale: 0, CustomTile: { Type, Thickness: 0.2, Stackable: false, Stretch: true } }` |
| `Custom_Token` | `Saved Objects/4  reis/5 players.json` | `CustomImage: { ImageURL, ImageSecondaryURL: "", ImageScalar: 1, WidthScale: 0, CustomToken: { Thickness: 0.2, MergeDistancePixels: 15, StandUp: false, Stackable: false } }` |
| Campos comuns de todo objeto | os três acima | `GUID` (6 hex), `Name`, `Transform { posX, posY, posZ, rotX, rotY, rotZ, scaleX, scaleY, scaleZ }`, `Nickname`, `Description`, `GMNotes`, `AltLookAngle {x,y,z}`, `ColorDiffuse {r,g,b}`, `LayoutGroupSortIndex: 0`, `Value: 0`, `Locked`, `Grid: true`, `Snap: true`, `IgnoreFoW: false`, `MeasureMovement: false`, `DragSelectable: true`, `Autoraise: true`, `Sticky: true`, `Tooltip: true`, `GridProjection: false`, `HideWhenFaceDown: false`, `Hands: false`, `LuaScript`, `LuaScriptState`, `XmlUI` (`""`) |
| Miniatura | `Saved Objects/*.png` | PNG de 256×256 ao lado do `.json`, com o mesmo nome |
| Névoa | `Os 4 reis/TS_Save_36.json` (`FogOfWar`), `SODL/TS_Save_70.json` (`FogOfWarTrigger`) | Fica para a Etapa 11 (a névoa ainda não tem tela) |

**Supabase (documentação oficial, conferida em 2026-12-24):**
- **Upload:** `POST {url}/storage/v1/object/{bucket}/{caminho}`, com o cabeçalho `apikey: <chave secreta sb_secret_…>` (o portal monta o `Authorization` sozinho), `Content-Type` e `x-upsert: true`.
- **Link público:** `{url}/storage/v1/object/public/{bucket}/{caminho}`.

## Global Constraints

- **Não inventar campos do JSON do TTS:** só os da tabela acima, com os mesmos valores padrão. Os números que faltam (escala de tile e token, rotação, orientação) saem da Tarefa 4, nunca de suposição.
- **Chave do Supabase só no cofre do Windows** (`keyring`, serviço já usado pelas chaves de IA, entrada `supabase`). Ela nunca aparece em arquivo, log, interface ou JS: o JS manda a chave uma vez para o Rust guardar e depois só pergunta se ela existe. A URL do projeto e o nome do bucket ficam em `biblioteca.json` (`envio: { url, bucket }`), porque não são segredo.
- **O usuário digita a chave no Croqui, nunca no chat.** Criar a conta e o projeto do Supabase é com ele (Tarefa 0).
- **Só gravar dentro de `Documents/My Games/Tabletop Simulator/Saves/Saved Objects/Croqui/`.** Nunca alterar outros arquivos do TTS. Substituir um Saved Object com o mesmo nome pede confirmação.
- **Imagens do usuário só são lidas.** O envio manda cópias para o bucket; nada muda nas pastas dele.
- **Nomes no bucket pelo conteúdo** (`croqui/<sha256>.<ext>`, com `crypto.subtle`, sem dependência nova): a mesma imagem nunca sobe duas vezes, e reenviar o mapa só sobe o que mudou.
- **Nenhuma dependência nova**, nem no Cargo nem no npm.
- **Texto e visual:** português; tokens e componentes de `src/components/ui/`. Usar as skills `frontend-design` e `design-system` nas Tarefas 2 e 6, e `conferir-no-app` para conferir as telas.
- **Git:** caminhos explícitos, nunca `git add -A`. Ramo `etapa-9-exportar-tts`.
- **Antes de fechar uma tarefa:** `npm run checar`.

## Decisões para o usuário confirmar ao aprovar o plano

1. **Fundo achatado em JPEG (qualidade 90), não em PNG.** O fundo não precisa de transparência, e um mapa de 40×30 quadrados em 140 px por quadrado (5.600×4.200) passa de 30 MB em PNG e fica perto de 5 MB em JPEG. O plano gratuito do Supabase tem 1 GB de espaço. Os tokens sobem como estão, em PNG com transparência. O `CLAUDE.md` diz PNG; com o OK do usuário, ele passa a dizer "JPEG para o fundo".
2. **Lado máximo de 8.192 px na imagem do fundo:** acima disso, os pixels por quadrado diminuem. É o limite comum de textura das placas de vídeo; a calibração confere com um mapa grande.
3. **O fundo vai como `Custom_Tile` (`Type: 0`, quadrado, `Stretch: true`) e travado (`Locked: true`).** O tile estica a imagem para o tamanho dado, e travado o mapa não se mexe quando os jogadores arrastam tokens. O `CLAUDE.md` diz "tile/board".
4. **Uma unidade do TTS por quadrado,** como a grade padrão do TTS (tamanho 1). O mestre põe a grade do TTS em tamanho 1 para os tokens encaixarem.

## Review Focus

1. **Nome do mapa com caracteres proibidos no Windows** (`Porão: ritual?`), nome vazio ou só espaços: o arquivo ganha um nome seguro (`Porão ritual`, ou "Mapa sem nome"), nunca sai da pasta `Croqui/` (`..\`, `/`) e nunca apaga outro sem confirmação. Testes na Tarefa 5 (TS e Rust).
2. **Supabase fora do ar, chave errada ou sem internet no meio do envio:** a mensagem diz o que houve ("A chave do Supabase foi recusada."), nenhum arquivo é gravado no TTS pela metade e "Tentar de novo" reaproveita as imagens que já subiram. Testes nas Tarefas 2 e 5.
3. **Mapa com imagem que sumiu do disco** (pasta renomeada): o envio para antes de subir algo e diz qual imagem falta. Teste na Tarefa 5.
4. **Mapa sem tokens, mapa com camada escondida e token girado:** o Saved Object sai só com o tile; props de camada escondida não entram na imagem; a rotação segue a calibração. Testes nas Tarefas 1 e 3.
5. **Mapa de 100×100 quadrados:** a imagem respeita os 8.192 px, a tela mostra o progresso e não trava sem aviso. Teste na Tarefa 3 (conta pura) e conferência no app.

---

## Tarefa 0 (usuário, antes de construir): criar o Supabase

- [ ] O usuário cria a conta gratuita em supabase.com e um projeto (região São Paulo). Ou dá o OK para eu criar o projeto pelo conector do Supabase depois que a conta existir.
- [ ] Em Storage, um bucket **público** chamado `croqui`. Com o OK do usuário, crio pelo conector.
- [ ] O usuário anota a **URL do projeto** e a **chave secreta** (`sb_secret_…`, em Project Settings → API Keys). Ele as digita na Tarefa 2, na tela do Croqui, nunca no chat.

## Tarefa 1: Formato do TTS e conversão de coordenadas

**Files:**
- Create: `src/export/tts.ts`, `src/export/tts.test.ts`

**Interfaces:**
- Produces:
  - `type MedidasTts = { tilePorUnidade: number; tokenPorUnidade: number; rotacaoSinal: 1 | -1; tileRotY: number }`, com o `MEDIDAS_TTS` provisório (`1, 1, 1, 180`) até a Tarefa 4;
  - `paraTts(centro: { x: number; y: number }, grade: { colunas: number; linhas: number }): { posX: number; posZ: number }`: o centro do mapa fica na origem, `posX = x − colunas/2` e `posZ = linhas/2 − y`;
  - `type ImagensEnviadas = { fundo: string; tokens: Record<string, string> }`: os links, pela id da imagem do mapa;
  - `objetoSalvo(mapa: Mapa, imagens: ImagensEnviadas, medidas: MedidasTts, gerarGuid?: () => string): ObjetoSalvoTts`: a embalagem, com o tile primeiro e um `Custom_Token` por token;
  - `novoGuid(aleatorio?: () => number): string`: 6 dígitos hexadecimais.

- [ ] **Step 1: Testes (falhando):**
  - `'a embalagem tem exatamente os campos do Saved Object real'`: as chaves de topo são iguais às de `Altar final.json`, na mesma ordem.
  - `'o tile cobre a grade, travado, com a imagem do fundo'`: `Name: 'Custom_Tile'`, `Locked: true`, `CustomTile: { Type: 0, Thickness: 0.2, Stackable: false, Stretch: true }`, `scaleX = colunas × tilePorUnidade` e `scaleZ = linhas × tilePorUnidade`.
  - `'cada token vira Custom_Token no quadrado certo, com nome e descrição'`: um token em (2,5; 1,5) num mapa de 10×6 fica em `posX: −2,5` e `posZ: 1,5`. Saem `Nickname` e `Description`, `Locked: false` e `CustomToken` igual ao do exemplo.
  - `'token girado e maior'`: `rotY = rotacao × rotacaoSinal` (de 0 até menos de 360); `scaleX = w × tokenPorUnidade`.
  - `'mapa sem tokens: só o tile'`.
  - `'GUIDs de 6 hexadecimais e sem repetir no mesmo objeto'`.
- [ ] **Step 2:** `npx vitest run src/export/tts.test.ts`. Expected: FAIL (o módulo não existe).
- [ ] **Step 3:** implementar. Os campos e valores padrão saem da tabela "O que já se sabe", sem nenhum a mais. `posY` é 1 para o tile e 1,5 para os tokens (eles caem em cima).
- [ ] **Step 4:** `npx vitest run src/export`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(export): formato do Saved Object do TTS e coordenadas`.

## Tarefa 2: Envio ao Supabase (Rust, cofre e tela)

**Files:**
- Create: `src-tauri/src/envio.rs`, `src/platform/envio.ts`, `src/dialogs/ConfiguracoesEnvio.tsx` (+ `.module.css`)
- Modify: `src-tauri/src/lib.rs`, `src-tauri/src/biblioteca.rs`, `src/platform/biblioteca.ts`, `src/store/uiStore.ts`, `src/editor/comandos.ts`, `src/panels/BarraSuperior.tsx`, `src/App.tsx`

**Interfaces:**
- Produces:
  - Comandos Rust:
    - `guardar_chave_envio(chave)`, `apagar_chave_envio()`, `tem_chave_envio() -> bool`;
    - `enviar_imagem(url, bucket, caminho, tipo, bytes) -> String`, que devolve o link público;
    - `testar_envio(url, bucket) -> ()`, que sobe `croqui/teste.txt` e lê o link público de volta.
  - Em TS:
    - `ConfigEnvio = { url: string; bucket: string }` em `biblioteca.json` (`envio?`);
    - `linkPublico(url, bucket, caminho)` puro.

- [ ] **Step 1: Testes Rust (falhando)** em `envio.rs`, sobre funções puras:
  - `pedido_de_envio` monta o `POST` certo: `{url}/storage/v1/object/{bucket}/{caminho}`, cabeçalhos `apikey`, `Content-Type` e `x-upsert: true`, sem barra dobrada quando a URL termina em `/`;
  - `link_publico` monta o link certo;
  - `erro_do_envio(status, corpo)`:
    - 401 e 403 dão "A chave do Supabase foi recusada.";
    - 404 dá "O bucket "croqui" não existe no Supabase.";
    - falta de rede dá "Sem conexão com o Supabase.";
    - a chave nunca aparece na mensagem.
  - Também: um caminho com `..` ou que não começa com `croqui/` é recusado.
  - Testes TS: `linkPublico`, e `ConfigEnvio` lido e gravado em `biblioteca.json` (o mapa antigo, sem `envio`, continua abrindo).
- [ ] **Step 2:** `cargo test envio` e `npx vitest run src/platform`. Expected: FAIL.
- [ ] **Step 3:** implementar o Rust: `reqwest`, com a chave lida do cofre dentro do comando e prazo de 60 s por imagem. Implementar também o lado TS.
- [ ] **Step 4:** a janela "Configurações de envio" (menu Ferramentas, sem atalho), com as skills de tela. Ela tem:
  - os campos URL do projeto, bucket (padrão `croqui`) e chave secreta (campo de senha; depois de guardada, mostra só "Chave guardada" e "Trocar chave");
  - o botão "Testar envio", com Loading e com sucesso ou erro;
  - uma nota curta de onde achar cada dado.
- [ ] **Step 5:** `npm run checar`. Expected: tudo ok.
- [ ] **Step 6: Commit** `feat(envio): imagens no Supabase com a chave no cofre`.

## Tarefa 3: Achatar o mapa numa imagem

**Files:**
- Create: `src/export/achatar.ts`, `src/export/achatar.test.ts`, `src/platform/desenharMapa.ts`

**Interfaces:**
- Produces:
  - `resolucaoDoFundo(grade: { colunas; linhas; pxPorQuadrado }, maximo = 8192): { largura: number; altura: number; pxPorQuadrado: number }`;
  - `pecasDesenhaveis(mapa: Mapa): { fundo: Fundo; props: Prop[] }`: só os props de camadas visíveis, na ordem das camadas (de baixo para cima) e depois na ordem do mapa;
  - `desenharMapa(mapa: Mapa, opcoes: { grade: boolean }): Promise<{ fundo: Blob; miniatura: Blob }>` (JPEG 90 e PNG 256×256).

- [ ] **Step 1: Testes (falhando)** das funções puras:
  - `resolucaoDoFundo`: 40×30 em 140 dá 5.600×4.200; 100×100 em 140 dá 8.192×8.192, com `pxPorQuadrado` 81 (arredondado para baixo, para caber);
  - `pecasDesenhaveis`: tira a camada escondida e respeita a ordem.
- [ ] **Step 2:** `npx vitest run src/export/achatar.test.ts`. Expected: FAIL.
- [ ] **Step 3:** implementar.
  - `desenharMapa` usa um `OffscreenCanvas`, com `carregarImagem` (já tem `crossOrigin`). Ele desenha:
    - o fundo nos 4 tipos: cor, textura repetida a cada `quadrados`, imagem esticada na grade, mosaico com a cor da sobra;
    - os props com centro, tamanho e rotação;
    - a grade, se pedida, com a mesma cor e espessura da grade do editor.
  - A miniatura é a imagem reduzida, com faixas da cor do canvas para ficar quadrada.
- [ ] **Step 4:** conferir no app (skill `conferir-no-app`), num mapa gerado, que `desenharMapa` devolve as duas imagens sem `SecurityError`.
  - Se o canvas recusar a exportação, a correção é uma regra no ledger: um comando Rust `ler_imagem(caminho) -> bytes`, e as imagens entram como `Blob`, da mesma origem.
  - Salvar as duas imagens no scratchpad e olhar.
- [ ] **Step 5: Commit** `feat(export): achatar fundo e props numa imagem, com ou sem grade`.

## Tarefa 4: Calibração no TTS (com o usuário)

**Files:**
- Create: `src/export/calibracao.ts`
- Modify: `src/export/tts.ts`, `src/export/tts.test.ts`

Esta é a única parada da execução: as medidas vêm do TTS do usuário.

- [ ] **Step 1:** `calibracao.ts` gera e envia (Supabase da Tarefa 2) duas imagens:
  - uma de 1.000×600 px, com uma grade de 10×6 numerada e a palavra "CIMA" na borda de cima;
  - uma seta de 256×256 px apontando para cima.
  - Com elas, grava `Saved Objects/Croqui/Croqui - calibracao.json`, com:
    - o tile em escala 1, `rotY` 180 (como nos exemplos);
    - um token de seta em escala 1 com `rotY` 0;
    - outro token de seta em escala 1 com `rotY` 90.
  - Roda uma vez, por um comando escondido (`calibrarTts`, sem menu), que é apagado no fim da tarefa.
- [ ] **Step 2: Pedir ao usuário,** com a grade do TTS em tamanho 1 (Grid → tamanho 1, linhas ligadas), que carregue o objeto e responda:
  - quantos quadrados da grade do TTS o tile cobre de largura e de altura;
  - de quantos quadrados é cada token;
  - se "CIMA" aparece em cima, olhando da cadeira padrão;
  - para onde aponta a seta girada.
- [ ] **Step 3: Teste (falhando)** `'medidas da calibração'`, com os números do usuário: `tilePorUnidade = 1 / (quadrados cobertos por um tile de escala 1 ÷ 10)` (e o mesmo para os tokens), `tileRotY` e `rotacaoSinal` pelas respostas.
- [ ] **Step 4:** trocar `MEDIDAS_TTS` pelos valores medidos, com um comentário dizendo de onde vieram e a data. Apagar o comando escondido. `npx vitest run src/export`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(export): medidas do TTS calibradas com o usuário`.

## Tarefa 5: Montar e gravar o Saved Object

**Files:**
- Create: `src/store/envioStore.ts`, `src/store/envioStore.test.ts`, `src/export/nome.ts`, `src/export/nome.test.ts`
- Modify: `src-tauri/src/lib.rs` e `src-tauri/src/envio.rs` (gravação), `src/platform/envio.ts`

**Interfaces:**
- Consumes: Tarefas 1 a 4.
- Produces:
  - `nomeDoArquivo(nome: string): string`: tira `\ / : * ? " < > |` e caracteres de controle, junta os espaços, corta em 80 caracteres e usa "Mapa sem nome" se sobrar vazio;
  - comando Rust `salvar_objeto_tts(nome, json, miniatura, substituir) -> Result<String, String>`: recusa um nome que não passou pela mesma regra (a conferência é repetida no Rust) e um arquivo existente sem `substituir`, com o erro `"existe"`;
  - `useEnvioStore`:
    - `fase: 'parado' | 'achatando' | 'enviando' | 'gravando'`, `progresso: { feitos; total }` e `erro`;
    - `enviar(opcoes: { grade: boolean; substituir?: boolean }): Promise<'enviado' | 'existe' | 'erro'>`;
    - `cancelar()`.

- [ ] **Step 1: Testes (falhando):**
  - `nome.test.ts`: os casos do Review Focus 1.
  - Rust: o nome com `..` ou `/` é recusado, o arquivo existente sem `substituir` dá `"existe"` e a gravação fica só em `Saved Objects/Croqui/` (pasta temporária no teste).
  - `envioStore.test.ts`, com o `platform/envio` falso:
    - `'envia o fundo e uma imagem por token, sem repetir a mesma'` (dois tokens com a mesma imagem sobem uma vez só);
    - `'imagem sumida para antes de enviar e diz qual'`;
    - `'erro no meio não grava nada; tentar de novo não reenvia o que já subiu'` (os links ficam guardados por sha256 na memória da store);
    - `'arquivo existente devolve existe; com substituir, grava'`;
    - `'cancelar descarta o resto'`.
- [ ] **Step 2:** `npx vitest run src/export src/store/envioStore.test.ts` e `cargo test`. Expected: FAIL.
- [ ] **Step 3:** implementar.
  - A ordem: achatar, calcular o sha256 de cada imagem, enviar o que falta (o progresso conta), montar `objetoSalvo` e gravar.
  - A pasta é `document_dir()/My Games/Tabletop Simulator/Saves/Saved Objects/Croqui`. A subpasta `Croqui` é criada; a pasta do TTS, não. Se `Saves` não existir, o erro é "Não achei a pasta do Tabletop Simulator em Documentos.".
- [ ] **Step 4:** `npm run checar`. Expected: tudo ok.
- [ ] **Step 5: Commit** `feat(export): montar e gravar o Saved Object no TTS`.

## Tarefa 6: Janela "Enviar ao TTS" (Ctrl+E)

**Files:**
- Create: `src/dialogs/EnviarTts.tsx` (+ `.module.css`)
- Modify: `src/store/uiStore.ts`, `src/editor/comandos.ts` (`enviarTts`, Ctrl+E, ativo só com mapa aberto), `src/panels/BarraSuperior.tsx` (Arquivo: `[['enviarTts']]` depois de salvar), `src/App.tsx`

- [ ] **Step 1: Teste (falhando)** em `comandos.test.ts`: `enviarTts` tem o atalho Ctrl+E, não repete atalho e fica inativo sem mapa.
- [ ] **Step 2:** a janela, com as skills de tela.
  - **Campos:**
    - nome do objeto, que começa com o nome do mapa;
    - Toggle "Desenhar a grade na imagem", desligado por padrão, com a nota "Sem a grade, use a grade do próprio TTS.";
    - o caminho final em texto suave (`Saved Objects › Croqui › <nome>`).
  - **Estados:**
    - sem envio configurado: EmptyState "Configure o envio de imagens" com o botão "Configurar envio";
    - enviando: Loading com a fase e "3 de 7 imagens", e Cancelar;
    - arquivo existente: confirmação "Já existe um objeto com esse nome. Substituir?";
    - erro: ErrorState com a mensagem e "Tentar de novo";
    - sucesso: a janela fecha e o Toast diz "Mapa enviado ao TTS. No TTS: Objetos › Saved Objects › Croqui › <nome>.".
- [ ] **Step 3:** `npm run checar`. Expected: tudo ok. Conferir a janela no app (`conferir-no-app`), sem enviar de verdade.
- [ ] **Step 4: Commit** `feat(export): janela Enviar ao TTS (Ctrl+E)`.

## Fechamento

- [ ] Revisão do ramo inteiro por um revisor novo (Opus), com este Review Focus.
- [ ] Em `docs/plano.md`, marcar os itens da Etapa 9, atualizar "Onde paramos" e as decisões (JPEG, 8.192 px, tile travado, 1 unidade por quadrado). No `CLAUDE.md`, trocar "PNG" por "JPEG" para o fundo, se o usuário aprovar.
- [ ] Teste do usuário no TTS: um mapa gerado aparece no TTS com os tokens no lugar certo, um jogador conectado vê as imagens, e o mapa sai com e sem grade.
- [ ] Juntar no `main` e enviar só com o OK do usuário.

**Fica de fora (vai para outras etapas):**
- névoa como Hidden Zone (`FogOfWarTrigger`), na Etapa 11;
- miniatura do mapa em Meus mapas;
- modo ao vivo (porta 39999);
- apagar do Supabase as imagens que nenhum mapa usa mais.
