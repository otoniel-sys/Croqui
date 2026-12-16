# Etapa 6 — Salvar e abrir: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:executing-plans (ou subagent-driven-development) para executar tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** salvar o mapa num arquivo `.mapa.json` com as imagens copiadas ao lado, abrir de novo, listar os mapas em **Meus mapas** (com favoritos e recentes) e avisar antes de perder alterações. Salvar, mover a pasta para outro lugar e abrir devolve o mesmo mapa.

**Arquitetura:**
- **Rust (`src-tauri/src/projeto.rs`)** cuida do disco:
  - copia as imagens para `Nome_arquivos/`;
  - troca os caminhos completos por relativos;
  - grava com segurança (arquivo temporário e depois renomear);
  - na leitura, faz o caminho inverso.

  O Rust trata o mapa como JSON genérico e só mexe em `imagens.*.arquivo`. Quem valida o resto é o `zod`, na interface.
- **Estado do documento no `mapaStore`:**
  - `arquivo` é o caminho do `.mapa.json` aberto;
  - `salvo` é a referência do mapa gravado por último.

  Há alterações quando `presente !== salvo`. Como o histórico é imutável, desfazer até o ponto salvo volta a "sem alterações".
- **Fluxos em `src/projeto/acoes.ts`:** salvar, salvar como, abrir e proteger alterações. Os comandos, a biblioteca e a janela usam esse arquivo, e só `src/platform/projeto.ts` fala com o Tauri.
- **Meus mapas** é uma quarta aba da Biblioteca. A lista fica na mesma configuração da biblioteca (`biblioteca.json`, campo novo `mapas`). Os favoritos de mapa usam o mesmo conjunto `favoritos` das imagens, já que os caminhos nunca coincidem. Os **recentes** são os 5 primeiros dessa lista e aparecem na tela inicial (`CanvasVazio`).

**Tecnologia:** Tauri 2 (Rust, `serde_json`), React 19, TypeScript strict, Zustand, zod, Vitest, `cargo test`.

**Spec:** `docs/plano.md`, nas seções "Decisões" (linha Imagens), "Modelo de dados", "Arquivos no disco", "Arquitetura" (comandos Rust e cuidados técnicos), "Atalhos" e "Etapa 6". A direção geral está em `docs/superpowers/specs/2026-12-04-gerador-de-mapas-design.md` (seção 4, Meus mapas com favoritos).

## Regras gerais

- **Pasta das imagens:**
  - `C:/X/Mansao.mapa.json` guarda as imagens em `C:/X/Mansao_arquivos/`.
  - No JSON, o caminho fica relativo e com `/`: `Mansao_arquivos/barril-3f2a9c1d.png`.
- **Nome da cópia:** nome original sem extensão + `-` + 8 dígitos hexadecimais do FNV-1a 64 do conteúdo + extensão em minúsculas. Reaproveitar `fnv1a` de `biblioteca.rs`, que passa a ser `pub(crate)`.
- **Ao salvar, para cada imagem:**
  - se já está dentro da `_arquivos` deste mapa, só grava o caminho relativo;
  - senão, copia, a menos que a cópia já exista;
  - se a origem não existe mais, grava `Nome_arquivos/<nome do arquivo>` e devolve o caminho em `faltando`.

  Cópias e o JSON passam por `.tmp` e depois são renomeados. Salvar não apaga imagens antigas da pasta.
- **Ao abrir:**
  - caminho absoluto (`C:/`, `/`, `\\`) ou com o trecho `..` é recusado, e o arquivo não abre;
  - imagem que não existe vai para `faltando`, e o mapa abre mesmo assim;
  - imagem que existe é liberada no protocolo de imagens com `allow_file`.
- **Extensão:** o arquivo sempre termina em `.mapa.json`. Na janela do Windows, o filtro é `Mapa do Croqui` / `json`.
- **Nome sugerido em "Salvar como":** o `nome` do mapa, sem `<>:"/\|?*` nem caracteres de controle. Vazio vira `Mapa sem nome`.
- **Alterações não salvas:** um mapa novo só conta como "não salvo" depois da primeira mudança. O aviso aparece antes de Novo mapa, de abrir outro mapa (inclusive pela biblioteca e por Meus mapas) e ao fechar a janela. Os botões são **Cancelar**, **Descartar** e **Salvar**.
- **Abrir:** primeiro lê e valida o arquivo. Só se o arquivo for válido o aviso de alterações aparece. Um arquivo ruim nunca troca o mapa aberto.
- **Mensagens:**
  - sucesso: `Mapa salvo em Mansao.mapa.json`;
  - erros: em português, com no máximo 3 erros do zod e depois `e mais N`;
  - imagens faltando: **um** aviso só, `2 imagens não foram encontradas: barril.png, mesa.png`.
- **Permissões novas:** `dialog:allow-save`, `core:window:allow-set-title` e `core:window:allow-destroy`, em `src-tauri/capabilities/default.json`.
- **UI:** usar as skills `frontend-design` e `design-system` nas Tarefas 4 e 5, com os componentes de `src/components/ui/` e nenhum valor solto.
- **Dependências:** nenhuma nova.
- **Verificação:** antes de cada commit, rodar `npx tsc --noEmit`, `npm run lint` e `npx vitest run`. Nas tarefas com Rust, rodar também `cargo test` em `src-tauri/`.

## Pontos de atenção na revisão

1. **Ctrl+S duas vezes seguidas, ou salvar enquanto outro salvamento ainda roda:** o segundo é ignorado e o arquivo não se corrompe. (Teste na Tarefa 3: `salvar` com a plataforma pendente chama `salvarProjeto` uma vez só.)
2. **Mexer no mapa enquanto ele salva:** o estado continua "não salvo", porque `marcarSalvo` recebe o mapa que foi gravado, não o atual. (Teste na Tarefa 2, no `mapaStore`, e na Tarefa 3.)
3. **Abrir um JSON que não é do Croqui, quebrado ou de versão mais nova:** aparece um erro claro, o mapa aberto continua igual e o aviso de alterações não aparece. (Testes na Tarefa 2, `validarMapa` com `versao: 2`, e na Tarefa 3, `abrirArquivo` com erro.)
4. **Pasta movida ou renomeada depois de salvar:** abre com todas as imagens. (Teste Rust na Tarefa 1: `salvar_mover_a_pasta_e_abrir_devolve_o_mesmo_mapa`.)
5. **Mapa com várias imagens faltando:** abre com um aviso só, e não um por imagem. Salvar de novo não falha. (Teste Rust na Tarefa 1; teste TS na Tarefa 3: `avisar` chamado uma vez; as camadas do canvas pulam caminhos já avisados.)

---

### Task 1: ler e salvar projeto no Rust

**Arquivos:**
- Criar: `src-tauri/src/projeto.rs` (testes no próprio arquivo, como em `biblioteca.rs`)
- Modificar: `src-tauri/src/biblioteca.rs` (`fnv1a` passa a `pub(crate)`), `src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json`

**Interfaces:**
- Produz, em `projeto.rs`:
  - `pub fn pasta_de_arquivos(caminho_mapa: &Path) -> PathBuf`. Tira `.mapa.json` (ou, na falta dele, a extensão) e acrescenta `_arquivos`.
  - `pub struct Salvo { pub faltando: Vec<String> }`, serializado em camelCase.
  - `pub fn salvar_projeto_em(caminho: &Path, mapa: serde_json::Value) -> Result<Salvo, String>`.
  - `pub struct ProjetoLido { pub mapa: serde_json::Value, pub faltando: Vec<String> }`. Em `faltando`, os caminhos são completos e com `/`.
  - `pub fn ler_projeto_de(caminho: &Path) -> Result<ProjetoLido, String>`.
- Comandos Tauri em `lib.rs`, ambos com `em_segundo_plano`:
  - `salvar_projeto(caminho: String, mapa: Value) -> Result<Salvo, String>`;
  - `ler_projeto(app, caminho: String) -> Result<ProjetoLido, String>`, que chama `allow_file` para cada imagem que existe.

- [ ] **Passo 1: escrever os testes (com `tempfile`).**
  - `pasta_de_arquivos_tira_a_extensao_dupla`: `X/Mansao.mapa.json` → `X/Mansao_arquivos`; `X/Velho.json` → `X/Velho_arquivos`.
  - `salvar_copia_imagens_e_grava_caminho_relativo`: um mapa com uma imagem em `origem/barril.png` grava `imagens.i1.arquivo` igual a `Mansao_arquivos/barril-XXXXXXXX.png`, e o arquivo copiado existe.
  - `salvar_duas_vezes_nao_duplica_copias`: depois de duas gravações, `Mansao_arquivos` tem 1 arquivo.
  - `salvar_nao_deixa_tmp`: nenhum arquivo `.tmp` sobra na pasta.
  - `salvar_com_imagem_que_sumiu_lista_em_faltando`: grava sem erro, e `faltando` traz o caminho.
  - `salvar_mover_a_pasta_e_abrir_devolve_o_mesmo_mapa`: salvar em `a/Mansao.mapa.json`, renomear `a` para `b` e ler `b/Mansao.mapa.json`. O mapa lido é igual ao salvo, com `arquivo` trocado por `b/Mansao_arquivos/...`, e `faltando` vem vazio.
  - `ler_recusa_caminho_absoluto_e_com_ponto_ponto`: `C:/x.png` e `../x.png` dão `Err` com o texto `fora da pasta do mapa`.
  - `ler_lista_imagens_faltando_e_abre_mesmo_assim`.
  - `ler_json_invalido_da_erro_em_portugues`: a mensagem contém `não é um mapa do Croqui`.
  - `ler_arquivo_inexistente_da_erro`: a mensagem contém `não encontrado`.
- [ ] **Passo 2:** `cargo test` deve FALHAR (as funções ainda não existem).
- [ ] **Passo 3: implementar** `projeto.rs` seguindo as regras gerais. Depois registrar os comandos em `lib.rs` e acrescentar as três permissões em `default.json`.
- [ ] **Passo 4:** `cargo test` deve PASSAR, junto com os 13 testes que já existem.
- [ ] **Passo 5:** commit `feat(projeto): ler e salvar .mapa.json com imagens copiadas`.

### Task 2: estado do documento e regras puras

**Arquivos:**
- Criar: `src/projeto/arquivo.ts` e `src/projeto/arquivo.test.ts`
- Modificar: `src/model/esquema.ts`, `src/model/esquema.test.ts`, `src/store/mapaStore.ts`, `src/store/mapaStore.test.ts`

**Interfaces:**
- Produz, em `src/projeto/arquivo.ts`:
  - `EXTENSAO_MAPA = '.mapa.json'`;
  - `garantirExtensao(caminho: string): string`;
  - `nomeDoMapa(caminho: string): string`, que tira a pasta e `.mapa.json`;
  - `nomeDeArquivoSeguro(nome: string): string`;
  - `resumirErros(erros: readonly string[], maximo = 3): string`;
  - `textoFaltando(caminhos: readonly string[]): string`.
- Produz, no `mapaStore`:
  - os campos `arquivo: string | null` e `salvo: Mapa | null`;
  - `abrirMapa(mapa: Mapa, arquivo?: string | null)`, que grava `salvo = mapa` e `arquivo = arquivo ?? null`;
  - `marcarSalvo(arquivo: string, mapa: Mapa)`;
  - a função `temAlteracoes(estado: Pick<MapaStore, 'historico' | 'salvo'>): boolean` e o hook `useTemAlteracoes()`.
- `validarMapa`: quando `versao` é um número maior que `VERSAO_MAPA`, devolve só o erro `Este mapa foi salvo por uma versão mais nova do Croqui.`

- [ ] **Passo 1: escrever os testes.**
  - `garantirExtensao`:
    - `a/Mansao` → `a/Mansao.mapa.json`;
    - `a/Mansao.json` → `a/Mansao.mapa.json`;
    - `a/Mansao.mapa.json` fica igual;
    - `a/Mansao.MAPA.JSON` fica igual.
  - `nomeDeArquivoSeguro`: `'Porão: 1/2?'` → `'Porão 12'`; `'  '` → `'Mapa sem nome'`.
  - `resumirErros`: com 5 erros, mostra os 3 primeiros e termina com `e mais 2`.
  - `textoFaltando`:
    - com um caminho: `1 imagem não foi encontrada: barril.png`;
    - com cinco: os 3 primeiros nomes e `e mais 2`.
  - `validarMapa({ ...mapaDeExemplo(), versao: 2 })`: o único erro é a mensagem de versão mais nova.
  - `mapaStore`:
    - depois de `abrirMapa`, `temAlteracoes` é falso;
    - depois de `alterar`, é verdadeiro;
    - depois de `desfazer`, volta a falso;
    - `marcarSalvo(caminho, mapaGravado)` seguido de outro `alterar` continua verdadeiro;
    - `marcarSalvo` com o mapa de antes de uma mudança feita durante o salvamento continua verdadeiro.
- [ ] **Passo 2:** os testes devem FALHAR.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** a suíte deve PASSAR.
- [ ] **Passo 5:** commit `feat(projeto): estado do documento e regras de arquivo`.

### Task 3: salvar, salvar como e abrir

**Arquivos:**
- Criar: `src/platform/projeto.ts`, `src/projeto/acoes.ts`, `src/projeto/acoes.test.ts` e `src/editor/imagensAvisadas.ts`
- Modificar: `src/editor/comandos.ts`, `src/editor/CamadaObjetos.tsx` e `src/editor/CamadaFundo.tsx`

**Interfaces:**
- Produz, em `src/platform/projeto.ts`:
  - `salvarProjeto(caminho: string, mapa: Mapa): Promise<{ faltando: string[] }>`;
  - `lerProjeto(caminho: string): Promise<{ mapa: unknown; faltando: string[] }>`;
  - `escolherArquivoParaAbrir(): Promise<string | null>` e `escolherOndeSalvar(sugestao: string): Promise<string | null>`, que devolvem o caminho com `/`.
- Produz, em `src/projeto/acoes.ts`:
  - `salvar(): Promise<boolean>`: sem `arquivo`, chama `salvarComo`;
  - `salvarComo(): Promise<boolean>`;
  - `abrirArquivo(caminho: string): Promise<void>`;
  - `escolherEAbrir(): Promise<void>`.

  Neste momento, `abrirArquivo` abre direto. A proteção entra na Tarefa 4.
- Produz, em `src/editor/imagensAvisadas.ts`:
  - `jaAvisada(caminho: string): boolean`;
  - `marcarAvisadas(caminhos: readonly string[]): void`.

  Esse conjunto fica no módulo e substitui o `arquivosAvisados` local de `CamadaObjetos`. `CamadaFundo` também passa a usá-lo.
- Comandos: `abrir`, `salvar` e `salvarComo` ganham `executar`, que chama as ações acima com `void`.

- [ ] **Passo 1: escrever os testes**, com `vi.mock('../platform/projeto')` e espiões em `useAvisoStore`, no padrão de `bibliotecaStore.test.ts`.
  - `salvar` sem arquivo chama `escolherOndeSalvar` com `Mansao.mapa.json` (o nome do mapa). Depois:
    - chama `salvarProjeto` com o caminho acrescido da extensão;
    - deixa `arquivo` definido e `temAlteracoes` falso;
    - avisa sucesso.
  - Cancelar a janela devolve `false`, e nada é gravado.
  - Com `salvarProjeto` pendente, um segundo `salvar()` devolve `false` sem chamar de novo.
  - `alterar` durante o salvamento: ao terminar, `temAlteracoes` continua verdadeiro.
  - `salvarProjeto` rejeitado com texto: aviso de erro `Não foi possível salvar o mapa. <texto>`, e `temAlteracoes` continua verdadeiro.
  - `abrirArquivo` com um mapa válido:
    - abre o mapa e define `arquivo`;
    - se `faltando` tem 2 caminhos, chama `avisar` uma vez com `textoFaltando`, e `jaAvisada` vale para os dois.
  - `abrirArquivo` com dados inválidos ou com `lerProjeto` rejeitado: aviso de erro começando por `Não foi possível abrir Mansao.mapa.json.`, e o mapa aberto continua o mesmo (mesma referência).
- [ ] **Passo 2:** os testes devem FALHAR.
- [ ] **Passo 3: implementar.**
  - Usar um `let salvando = false` no módulo, liberado num `finally`.
  - Ao salvar, gravar o `historico.presente` lido no começo e passar esse mesmo objeto para `marcarSalvo`.
  - Ao abrir, chamar `marcarAvisadas(faltando)` antes de `abrirMapa`.
- [ ] **Passo 4:** a suíte deve PASSAR.
- [ ] **Passo 5:** commit `feat(projeto): salvar, salvar como e abrir`.

### Task 4: aviso de alterações não salvas, título e fechar a janela

**Arquivos:**
- Criar: `src/dialogs/AlteracoesNaoSalvas.tsx`
- Modificar:
  - `src/store/uiStore.ts`, `src/projeto/acoes.ts`, `src/projeto/acoes.test.ts` e `src/platform/projeto.ts`;
  - `src/editor/comandos.ts`, `src/panels/Biblioteca.tsx`, `src/panels/BarraStatus.tsx` e `src/App.tsx`.

**Interfaces:**
- `Dialogo` ganha `{ tipo: 'alteracoesNaoSalvas'; continuar: () => void }`.
- Produz, em `acoes.ts`, `protegerAlteracoes(acao: () => void): void`. Sem alterações, executa `acao` na hora. Com alterações, abre o diálogo.
- No diálogo:
  - **Salvar:** fecha o diálogo e, se `await salvar()` der certo, chama `continuar()`;
  - **Descartar:** fecha e continua;
  - **Cancelar** ou Esc: só fecha.
- Produz, em `platform/projeto.ts`:
  - `definirTituloJanela(titulo: string): Promise<void>`;
  - `aoPedirFechar(antes: () => boolean): Promise<() => void>`. Quando `antes()` devolve `false`, o fechamento é impedido.
  - `fecharJanelaDeVez(): Promise<void>`, com `destroy()`.

  Fora do app (`!dentroDoApp()`), as três funções não fazem nada.
- Onde a proteção entra:
  - os comandos `novo` e `abrir`;
  - o clique num mapa da Biblioteca;
  - o fim de `abrirArquivo`, depois de validar;
  - o fechamento da janela, num `useEffect` do `App`: com alterações, impede o fechamento e chama `protegerAlteracoes(() => void fecharJanelaDeVez())`.
- O título da janela fica `Mansao • — Croqui` com alterações e `Mansao — Croqui` sem elas. Sem mapa aberto, fica `Croqui`.
- A `BarraStatus` mostra `Não salvo` ao lado do nome quando há alterações.

- [ ] **Passo 1: escrever os testes** em `acoes.test.ts`.
  - `protegerAlteracoes` sem alterações executa na hora e não abre diálogo.
  - Com alterações, abre o diálogo e não executa.
  - `abrirArquivo` com dados inválidos e alterações pendentes não abre o diálogo.
- [ ] **Passo 2:** os testes devem FALHAR.
- [ ] **Passo 3: implementar.** O diálogo usa `Modal` e `Button`, com **Salvar** em `primary` e **Descartar** em `danger`. O texto é: `"Mansao" tem alterações que não foram salvas. Quer salvar antes de continuar?`
- [ ] **Passo 4:** a suíte deve PASSAR. Rodar `npm run tauri dev` e conferir que fechar a janela com alterações mostra o aviso.
- [ ] **Passo 5:** commit `feat(projeto): aviso de alterações não salvas`.

### Task 5: Meus mapas e recentes

**Arquivos:**
- Criar: `src/biblioteca/meusMapas.ts`, `src/biblioteca/meusMapas.test.ts` e `src/panels/MeusMapas.tsx`
- Modificar:
  - `src-tauri/src/biblioteca.rs`;
  - `src/platform/biblioteca.ts`, `src/biblioteca/itens.ts` (exportar `chaveDoCaminho`) e `src/store/bibliotecaStore.ts` (com o teste);
  - `src/panels/Biblioteca.tsx`, `src/editor/CanvasVazio.tsx` e `src/projeto/acoes.ts`.

**Interfaces:**
- **Rust:** `Config` ganha `#[serde(default)] pub mapas: Vec<MapaSalvo>`, com `MapaSalvo { caminho: String, nome: String, aberto_em: u64 }` (milissegundos, camelCase).
- **TS:** `MapaSalvo = { caminho: string; nome: string; abertoEm: number }`, e `ConfigBiblioteca` ganha `mapas`.
- Produz, em `meusMapas.ts`, todas devolvendo a lista do mais recente para o mais antigo:
  - `registrarMapa(lista, { caminho, nome }, agora: number): MapaSalvo[]`, que tira a entrada de mesmo `chaveDoCaminho` e põe a nova no topo;
  - `esquecerMapa(lista, caminho): MapaSalvo[]`;
  - `recentes(lista, quantidade = 5): MapaSalvo[]`;
  - `filtrarMapas(lista, busca: string, soFavoritos: boolean, favoritos: ReadonlySet<string>): MapaSalvo[]`, com a busca no nome, sem acento.
- Produz, no `bibliotecaStore`:
  - o campo `mapas`;
  - `registrarMapa(caminho, nome)` e `esquecerMapa(caminho)`. O segundo também tira o caminho de `favoritos`. Os dois chamam `guardar()`, que passa a gravar `mapas`;
  - o campo `aba: Categoria | 'meusMapas'` e `definirAba`. Uma aba de imagem também atualiza `filtro.categoria`. `importarPasta` leva `aba` para a categoria importada.
- `acoes.ts` chama `registrarMapa` depois de salvar e depois de abrir.
- `abrirArquivo` de um caminho que não existe: além do erro, a entrada continua em Meus mapas e pode ser removida pelo X.
- **UI:**
  - **Aba Meus mapas:** a lista tem busca e o botão de só favoritos. Cada linha mostra o nome, a pasta (com o caminho no `title`), a estrela e um X **Remover da lista**, sem confirmação (o arquivo continua no PC). Clicar na linha chama `abrirArquivo`. Com a lista vazia, aparece `EmptyState` com o texto `Os mapas que você salvar ou abrir aparecem aqui.`
  - **`CanvasVazio`:** abaixo dos botões, os 5 recentes, como botões com o nome e a pasta. Com a lista vazia, não aparece nada.

- [ ] **Passo 1: escrever os testes.**
  - **Rust:** `config_sem_mapas_le_lista_vazia` (um `biblioteca.json` antigo continua abrindo) e `config_ida_e_volta`, agora com `mapas`.
  - **`meusMapas`:**
    - registrar de novo o mesmo caminho, com outra caixa de letra, não duplica e vai para o topo;
    - `recentes` com 7 itens devolve 5;
    - `filtrarMapas('porao', …)` acha `Porão`;
    - `soFavoritos` filtra.
  - **`bibliotecaStore`:**
    - `registrarMapa` grava a configuração com `mapas`;
    - `esquecerMapa` tira o caminho dos favoritos.
- [ ] **Passo 2:** os testes devem FALHAR.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** `cargo test` e a suíte TS devem PASSAR.
- [ ] **Passo 5:** commit `feat(biblioteca): Meus mapas e recentes`.

### Task 6: fechamento da etapa

- [ ] **Passo 1:** rodar `npx tsc --noEmit`, `npm run lint`, `npx vitest run` e `cargo test`.
- [ ] **Passo 2:** em `docs/plano.md`:
  - marcar os itens da Etapa 6;
  - acrescentar em "Decisões" as linhas de Meus mapas (aba da Biblioteca, favoritos no mesmo conjunto), de "não salvo só depois da primeira mudança" e de imagem faltando ao salvar;
  - atualizar "Onde paramos".
- [ ] **Passo 3:** abrir o app (`npm run tauri dev`) e dar ao usuário a lista numerada de testes:
  1. Criar um mapa com battlemap, tokens e props e apertar Ctrl+S. A janela sugere o nome do mapa, e o aviso de salvo aparece.
  2. Mover a pasta do mapa para outro lugar, abrir pelo Ctrl+O e conferir que tudo volta igual.
  3. Mexer num objeto: aparece `Não salvo` e `•` no título. Ctrl+Z até o começo faz a marca sumir.
  4. Mexer e clicar em Novo mapa: o aviso aparece. Testar Cancelar, Descartar e Salvar.
  5. Mexer e fechar a janela pelo X: o aviso aparece.
  6. Apagar uma imagem da pasta `_arquivos` e abrir o mapa: ele abre com um aviso só e um marcador no lugar.
  7. Abrir um `.json` qualquer (por exemplo, o `package.json`): aparece um erro claro, e o mapa aberto continua.
  8. Ver o mapa em Meus mapas, favoritar, buscar e remover da lista. Com o app sem mapa aberto, conferir os recentes na tela inicial.
- [ ] **Passo 4:** commit `docs: fechar a Etapa 6`.

## Ficou para depois

- Miniatura do mapa em Meus mapas: precisa achatar o mapa em PNG, o que já entra na exportação para o TTS (Etapa 9).
- Salvar automaticamente ou guardar uma cópia de recuperação.
- "Abrir recente" no menu Arquivo: o `ContextMenu` ainda não tem submenu.
