# Biblioteca (Etapa 4) — plano de implementação

> **Para agentes:** use superpowers:executing-plans (ou superpowers:subagent-driven-development) para executar tarefa por tarefa. Os passos usam caixas (`- [ ]`) para acompanhar.

**Objetivo:** o painel Biblioteca vira o banco do Croqui: o usuário importa pastas do PC como **Mapas**, **Tokens** ou **Props**, vê miniaturas, busca, favorita, e um mapa da biblioteca abre a janela Novo mapa já com a imagem.

**Arquitetura:** o Rust lista as imagens de uma pasta (com tamanho em pixels), cria miniaturas de 256 px em cache e guarda a configuração (pastas e favoritos) em JSON na pasta de dados do app. A interface só fala com o Rust por `src/platform/biblioteca.ts`. Busca, etiquetas e regras de pastas são funções puras em `src/biblioteca/`, testadas. O estado fica em `src/store/bibliotecaStore.ts`.

**Tecnologias:** Tauri 2 (comandos Rust, protocolo de imagens, plugin de diálogo), crate `image`, React, Zustand, Vitest, `cargo test`.

**Proposta:** `docs/superpowers/specs/2026-12-04-gerador-de-mapas-design.md` (seção "2. O banco") e `docs/plano.md` (Etapa 4).

## Regras gerais

- Interface e mensagens em português; tema e componentes da skill `design-system` (nada de cor, espaço ou fonte solta).
- Toda conversa com o Tauri passa por `src/platform/`. Fora do app (Chrome), a biblioteca começa vazia e sem erro.
- Categorias: `'mapas' | 'tokens' | 'props'`.
- Miniatura: lado maior de **256 px**, PNG, em `<cache do app>/miniaturas/`.
- Formatos: `png`, `jpg`, `jpeg`, `webp` (já em `FORMATOS_IMAGEM`, `src/platform/imagens.ts`).
- Favoritos são guardados pelo **caminho** da imagem. Mover o arquivo perde o favorito (aceito nesta etapa; a leitura da Etapa 7 usa hash).
- Configuração: `<pasta de config do app>/biblioteca.json`, gravada em arquivo temporário e renomeada.
- Nunca apagar nem alterar arquivos das pastas do usuário.
- Dependências novas: `image` (Rust, previsto no plano) e `tempfile` (Rust, só para testes).

## Pontos de atenção na revisão

1. **Pasta que sumiu ou foi renomeada desde a última vez:** o app abre normalmente; aquela pasta mostra erro com "Tentar de novo" e "Remover". (Teste na Tarefa 1: listar pasta inexistente devolve erro em português.)
2. **Arquivo com extensão de imagem que não abre** (corrompido ou de outro formato): fica fora da lista; nada trava. (Teste na Tarefa 1.)
3. **Battlemap enorme (14.000 px):** a miniatura sai sem estourar a memória. (Tarefa 1 define o limite de memória do decodificador em 1 GiB.)
4. **A mesma pasta importada duas vezes**, mesmo com barras ou maiúsculas diferentes: aviso, sem duplicar. (Teste na Tarefa 3.)
5. **Caminhos com acento e espaços duplos** (`Porão`, `4  reis`): listar, miniatura e busca funcionam. (Testes nas Tarefas 1 e 3.)

---

### Tarefa 1: núcleo da biblioteca em Rust

**Arquivos:**
- Criar: `src-tauri/src/biblioteca.rs`
- Modificar: `src-tauri/Cargo.toml` (dependências), `src-tauri/src/lib.rs` (`mod biblioteca;`)

**Interfaces:**
- Produz (Rust, `biblioteca.rs`):
  - `struct ImagemDaPasta { caminho: String, largura_px: u32, altura_px: u32 }` com `#[serde(rename_all = "camelCase")]`
  - `enum Categoria { Mapas, Tokens, Props }` com `#[serde(rename_all = "lowercase")]`
  - `struct PastaBiblioteca { caminho: String, categoria: Categoria }`
  - `struct Config { versao: u32, pastas: Vec<PastaBiblioteca>, favoritos: Vec<String> }` (`Default`: versão 1, listas vazias)
  - `struct ConfigLida { config: Config, aviso: Option<String> }`
  - `fn listar_imagens_em(pasta: &Path) -> Result<Vec<ImagemDaPasta>, String>`
  - `fn criar_miniatura(origem: &Path, pasta_cache: &Path) -> Result<PathBuf, String>`
  - `fn ler_config_de(arquivo: &Path) -> ConfigLida`
  - `fn salvar_config_em(arquivo: &Path, config: &Config) -> Result<(), String>`

- [ ] **Passo 1: dependências.** Em `[dependencies]`: `image = { version = "0.25", default-features = false, features = ["png", "jpeg", "webp"] }`. Em `[dev-dependencies]`: `tempfile = "3"`.

- [ ] **Passo 2: escrever os testes** em `#[cfg(test)] mod testes` dentro de `biblioteca.rs`. As imagens de teste são criadas com `image::RgbaImage::new(w, h).save(...)` dentro de `tempfile::tempdir()`.

```rust
#[test] fn lista_imagens_de_subpastas_com_tamanho() {
    // raiz/Porão  duplo/Zumbi de Sangue.png (300×200) e raiz/mesa.jpg (140×140)
    // resultado ordenado por caminho; larguras e alturas certas; 2 itens
}
#[test] fn ignora_arquivos_que_nao_sao_imagem() {
    // raiz/notas.txt e raiz/quebrada.png (conteúdo "não é png") ficam fora
}
#[test] fn pasta_inexistente_da_erro_em_portugues() {
    // Err contendo "não encontrada"
}
#[test] fn miniatura_tem_no_maximo_256_e_e_reaproveitada() {
    // origem 1000×500 → miniatura 256×128; segunda chamada devolve o mesmo caminho
    // e não regrava (mesma data de modificação)
}
#[test] fn miniatura_de_arquivo_quebrado_da_erro() {}
#[test] fn config_ida_e_volta() {
    // salvar_config_em + ler_config_de devolvem a mesma Config; aviso None
}
#[test] fn config_ausente_vira_padrao() {}
#[test] fn config_corrompida_vira_padrao_e_e_guardada_ao_lado() {
    // arquivo com "{lixo": ConfigLida.config == Config::default(),
    // aviso Some(..), e existe "biblioteca.corrompida.json" na mesma pasta
}
```

- [ ] **Passo 3: rodar e ver falhar.** `cd src-tauri; cargo test biblioteca` → erros de compilação (funções não existem).

- [ ] **Passo 4: implementar.**
  - `listar_imagens_em`: percorre a pasta recursivamente (`std::fs::read_dir`, sem crate nova); extensão em minúsculas dentro de `FORMATOS`; tamanho com `image::image_dimensions` (lê só o cabeçalho); arquivo cujo cabeçalho falha fica de fora; ordena por caminho. Caminhos devolvidos com `/`.
  - `criar_miniatura`: nome do arquivo no cache = FNV-1a de 64 bits (função própria de ~6 linhas) sobre `caminho + tamanho em bytes + data de modificação`, em hexadecimal, `.png`. Se já existir, devolve. Decodifica com `ImageReader` + `Limits` com `max_alloc = Some(1 << 30)`, `thumbnail(256, 256)`, salva PNG.
  - `ler_config_de`: ausente → padrão sem aviso; JSON inválido → renomeia para `biblioteca.corrompida.json`, devolve padrão com aviso "As configurações da biblioteca estavam danificadas e foram recomeçadas."
  - `salvar_config_em`: cria a pasta, grava `biblioteca.json.tmp`, renomeia por cima.

- [ ] **Passo 5: rodar e ver passar.** `cargo test biblioteca` → 8 testes passam.

- [ ] **Passo 6: commit.** `feat(biblioteca): listar imagens, miniaturas e configuração no Rust`

### Tarefa 2: comandos Tauri e camada de plataforma

**Arquivos:**
- Modificar: `src-tauri/src/lib.rs`
- Criar: `src/platform/biblioteca.ts`

**Interfaces:**
- Consome: Tarefa 1.
- Produz (comandos Tauri): `listar_imagens(pasta: String)`, `miniatura(caminho: String) -> String` (caminho da miniatura), `ler_config() -> ConfigLida`, `salvar_config(config: Config)`.
- Produz (TS, `src/platform/biblioteca.ts`):
  - `type Categoria = 'mapas' | 'tokens' | 'props'`
  - `type ImagemDaPasta = { caminho: string; larguraPx: number; alturaPx: number }`
  - `type PastaBiblioteca = { caminho: string; categoria: Categoria }`
  - `type ConfigBiblioteca = { versao: number; pastas: PastaBiblioteca[]; favoritos: string[] }`
  - `escolherPasta(titulo: string): Promise<string | null>` (diálogo com `directory: true`)
  - `listarImagens(pasta: string): Promise<ImagemDaPasta[]>`
  - `enderecoMiniatura(caminho: string): Promise<string>` (URL pronta para `<img>`, via `convertFileSrc`; guarda em memória)
  - `lerConfig(): Promise<{ config: ConfigBiblioteca; aviso: string | null }>` (fora do Tauri: config vazia, sem aviso)
  - `salvarConfig(config: ConfigBiblioteca): Promise<void>` (fora do Tauri: não faz nada)
  - `dentroDoApp(): boolean` (`isTauri()` de `@tauri-apps/api/core`)

- [ ] **Passo 1: comandos em `lib.rs`.** Comandos `async`; o trabalho pesado vai em `tauri::async_runtime::spawn_blocking`. Caminhos da config: `app.path().app_config_dir()/biblioteca.json`; cache: `app.path().app_cache_dir()/miniaturas`. Liberação no protocolo de imagens (`app.asset_protocol_scope().allow_directory(pasta, true)`): a pasta listada em `listar_imagens`, cada pasta lida em `ler_config` e a pasta de miniaturas no `setup`. Registrar com `invoke_handler(tauri::generate_handler![...])`.

- [ ] **Passo 2: verificar.** `cargo check` sem erros; `cargo test` continua passando.

- [ ] **Passo 3: escrever `src/platform/biblioteca.ts`** com as assinaturas acima (`invoke` de `@tauri-apps/api/core`).

- [ ] **Passo 4: verificar.** `npx tsc --noEmit` e `npm run lint` sem erros.

- [ ] **Passo 5: commit.** `feat(biblioteca): comandos Tauri e camada de plataforma`

### Tarefa 3: regras puras da biblioteca

**Arquivos:**
- Criar: `src/biblioteca/itens.ts`, `src/biblioteca/itens.test.ts`, `src/biblioteca/fila.ts`, `src/biblioteca/fila.test.ts`

**Interfaces:**
- Consome: tipos de `src/platform/biblioteca.ts`; `nomeDoArquivo` de `src/model/criar.ts`.
- Produz (`itens.ts`):
  - `type ItemBiblioteca = ImagemDaPasta & { pasta: string; categoria: Categoria; nome: string; etiquetas: string[] }`
  - `normalizar(texto: string): string` — minúsculas, sem acentos
  - `etiquetasDoCaminho(caminho: string, pastaRaiz: string): string[]`
  - `criarItens(pasta: PastaBiblioteca, imagens: ImagemDaPasta[]): ItemBiblioteca[]`
  - `type Filtro = { categoria: Categoria; busca: string; soFavoritos: boolean }`
  - `filtrarItens(itens: ItemBiblioteca[], filtro: Filtro, favoritos: ReadonlySet<string>): ItemBiblioteca[]`
  - `adicionarPasta(pastas: PastaBiblioteca[], nova: PastaBiblioteca): { pastas: PastaBiblioteca[] } | { erro: string }`
- Produz (`fila.ts`): `criarFila(limite: number): <T>(tarefa: () => Promise<T>) => Promise<T>`

- [ ] **Passo 1: escrever os testes.**

```ts
// itens.test.ts
it('etiquetas saem das subpastas e do nome, sem acento', () => {
  expect(etiquetasDoCaminho('C:/Tokens/Criaturas/Zumbi de Sangue.png', 'C:/Tokens'))
    .toEqual(['criaturas', 'zumbi', 'de', 'sangue']);
  expect(etiquetasDoCaminho('C:\\Mapas\\Porão  duplo\\cripta_noite.webp', 'c:/mapas'))
    .toEqual(['porao', 'duplo', 'cripta', 'noite']);
});
it('busca acha por pedaço de palavra, sem acento, todas as palavras', () => {
  // itens: "Zumbi de Sangue" (tokens/criaturas), "Cultista" (tokens/npcs)
  // 'zumb sang' → só o zumbi; 'criat' → zumbi; 'cultista zumbi' → nenhum
});
it('filtra pela categoria e por favoritos, em ordem alfabética', () => {});
it('busca vazia mostra tudo da categoria', () => {});
it('não aceita a mesma pasta duas vezes, nem com barras e maiúsculas diferentes', () => {
  // existente 'C:/Mapas' (mapas); nova 'c:\\mapas\\' (tokens) → { erro } citando "Mapas"
});
it('aceita pasta nova', () => {});

// fila.test.ts
it('roda no máximo N tarefas ao mesmo tempo e todas terminam', async () => {
  // 10 tarefas com promessas controladas; nunca mais de 3 ativas; 10 resultados certos
});
it('uma tarefa que falha não trava a fila', async () => {});
```

- [ ] **Passo 2: rodar e ver falhar.** `npx vitest run src/biblioteca` → módulos não existem.

- [ ] **Passo 3: implementar.** Palavras separadas por espaço, `_`, `-` e `.`; a extensão não entra; comparação de pastas com `normalizar` + barras `/` + sem barra no fim. Ordem alfabética com `localeCompare(…, 'pt')`. Busca: cada palavra da busca precisa começar alguma etiqueta ou aparecer no nome normalizado.

- [ ] **Passo 4: rodar e ver passar.** `npx vitest run src/biblioteca`.

- [ ] **Passo 5: commit.** `feat(biblioteca): etiquetas, busca, pastas e fila de miniaturas`

### Tarefa 4: estado da biblioteca e comando Importar pasta

**Arquivos:**
- Criar: `src/store/bibliotecaStore.ts`
- Modificar: `src/App.tsx`, `src/editor/comandos.ts`, `src/panels/BarraSuperior.tsx` (menu Arquivo)

**Interfaces:**
- Consome: Tarefas 2 e 3; `useAvisoStore`.
- Produz (`useBibliotecaStore`):
  - `pastas: PastaBiblioteca[]`
  - `conteudo: Record<string, { estado: 'carregando' } | { estado: 'pronta'; itens: ItemBiblioteca[] } | { estado: 'erro'; mensagem: string }>` (chave: caminho da pasta)
  - `favoritos: ReadonlySet<string>`
  - `filtro: Filtro` (começa em `{ categoria: 'mapas', busca: '', soFavoritos: false }`)
  - `iniciar(): Promise<void>` — lê a config (mostra o aviso, se houver) e carrega todas as pastas; chamar de novo não faz nada
  - `importarPasta(categoria: Categoria): Promise<void>` — escolhe, valida com `adicionarPasta` (erro vira aviso), salva e carrega
  - `carregarPasta(caminho: string): Promise<void>`
  - `removerPasta(caminho: string): void` — salva
  - `alternarFavorito(caminho: string): void` — salva
  - `definirFiltro(mudanca: Partial<Filtro>): void`
- Produz (comando): `importarPasta: { rotulo: 'Importar pasta', atalho: 'Ctrl+I', icone: FolderPlus }`, que importa na categoria do filtro atual; no menu Arquivo, num grupo depois de Novo/Abrir.

- [ ] **Passo 1: implementar o store.** Toda mudança em pastas ou favoritos chama `salvarConfig`; falha ao salvar vira aviso de erro "Não foi possível guardar a biblioteca."
- [ ] **Passo 2: `App` chama `iniciar()` uma vez** (`useEffect` sem dependências).
- [ ] **Passo 3: verificar.** `npx tsc --noEmit`, `npm run lint`, `npm test`.
- [ ] **Passo 4: commit.** `feat(biblioteca): estado, configuração e comando Importar pasta`

### Tarefa 5: painel Biblioteca

**Arquivos:**
- Modificar: `src/panels/Biblioteca.tsx`
- Criar: `src/panels/Biblioteca.module.css`, `src/panels/Miniatura.tsx`
- Modificar: `src/theme/tokens.css` (só se faltar token)

**Interfaces:**
- Consome: Tarefas 3 e 4; `enderecoMiniatura`; `criarFila(3)` para as miniaturas.
- Produz: `Miniatura({ item, favorito, onFavoritar, onAbrir? })`.

Esboço (painel de 264 px):

```
Biblioteca                       [+]
[ Mapas | Tokens | Props ]
[ Buscar…                 ] [★]
┌──────┐ ┌──────┐ ┌──────┐
│ img ☆│ │ img ★│ │ img  │
└──────┘ └──────┘ └──────┘
 Porão     Cripta    Taverna
Pastas
 Mapas Patreon (128)        [↻] [×]
```

- [ ] **Passo 1: implementar.**
  - Abas de categoria com `role="tablist"`; busca com `Input`; o ★ é um `IconButton` que liga e desliga "só favoritos".
  - Grade: `grid-template-columns: repeat(auto-fill, minmax(…))` com tokens do tema. A `Miniatura` só pede a imagem quando aparece na tela (`IntersectionObserver`), pela fila de 3. Enquanto carrega, mostra o fundo do controle; se falhar, um ícone de imagem quebrada.
  - Estrela de favorito sobre a miniatura (`aria-pressed`), visível ao passar o mouse ou quando já favoritada. O nome do arquivo fica embaixo, cortado com reticências; o `title` traz nome e "L × A px".
  - Lista "Pastas" da categoria: nome da última pasta do caminho, quantidade de imagens, botões Recarregar e Remover.
  - Estados: sem pastas na categoria → `EmptyState` "Nenhuma pasta de mapas/tokens/props" + "Importar pasta"; pasta carregando → `Loading` "Lendo a pasta…"; pasta com erro → `ErrorState` com "Tentar de novo" (e o botão Remover na lista de pastas); busca sem resultado → "Nada encontrado"; favoritos vazios → "Nenhum favorito ainda. Clique na estrela de uma imagem para guardá-la aqui."
- [ ] **Passo 2: verificar.** `npx tsc --noEmit`, `npm run lint`, `npm test`.
- [ ] **Passo 3: commit.** `feat(biblioteca): painel com abas, busca, favoritos e miniaturas`

### Tarefa 6: mapa da biblioteca abre o Novo mapa

**Arquivos:**
- Modificar: `src/store/uiStore.ts`, `src/dialogs/NovoMapa.tsx`, `src/App.tsx`, `src/editor/comandos.ts`, `src/panels/Biblioteca.tsx`

**Interfaces:**
- Produz (`uiStore`): `dialogo: { tipo: 'novoMapa'; imagem: string | null } | null`; `abrirNovoMapa(imagem?: string): void` substitui `abrirDialogo('novoMapa')`.
- Produz: `NovoMapa({ imagemInicial }: { imagemInicial: string | null })`.

- [ ] **Passo 1: implementar.** Clicar (ou Enter) numa miniatura da aba Mapas chama `abrirNovoMapa(item.caminho)`. O `NovoMapa` com `imagemInicial` começa no fundo "Battlemap pronto", com a carga em "carregando", e carrega a imagem pelo mesmo caminho do botão Escolher imagem (extrair `usarImagem(caminho)`), aplicando a sugestão de grade e o nome. Na aba Tokens e Props o clique não faz nada nesta etapa (arrastar é a Etapa 5).
- [ ] **Passo 2: verificar.** `npx tsc --noEmit`, `npm run lint`, `npm test`.
- [ ] **Passo 3: commit.** `feat(biblioteca): abrir Novo mapa a partir de um mapa da biblioteca`

### Tarefa 7: teste no app e fechamento da etapa

- [ ] **Passo 1: criar uma pasta de teste** fora do projeto (na pasta temporária da sessão) com 300 PNGs de tamanhos variados, subpastas com acento e um arquivo quebrado.
- [ ] **Passo 2: no app (`npm run tauri dev`)**, conferir: importar essa pasta como Mapas sem travar; rolar a grade; buscar; favoritar; fechar e abrir o app (pastas e favoritos continuam); renomear a pasta no Windows e reabrir (erro com Tentar de novo/Remover); clicar num mapa abre o Novo mapa com a grade sugerida.
- [ ] **Passo 3: pedir ao usuário** para importar uma pasta real de battlemaps e uma de tokens.
- [ ] **Passo 4: fechar a etapa.** Marcar a Etapa 4 no `docs/plano.md`, atualizar "Onde paramos" (próximo: Etapa 5), commit e push.
