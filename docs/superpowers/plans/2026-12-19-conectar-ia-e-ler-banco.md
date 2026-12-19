# Conectar a IA e ler o banco — Plano de implementação (Etapa 7)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O usuário guarda a chave do Claude, do Gemini ou do GPT no cofre do Windows, testa a conexão e manda a IA ler os mapas do banco (um local por vez, com as variações agrupadas). As leituras ficam em `banco.json` e não são feitas de novo ao reabrir o app.

**Architecture:**
- **Regras puras em TS, testadas:** agrupar as variações de cada pasta de local, grade pelo nome da pasta, montar o pedido e conferir a resposta com `zod`.
- **Rust:**
  - o cofre de chaves;
  - a imagem reduzida com a grade numerada;
  - um adaptador por provedor (montar o pedido, ler a resposta, listar modelos), testado com respostas gravadas;
  - o HTTP;
  - `banco.json`.
- **Caminho de cada leitura:** a interface manda ao Rust um pedido neutro (`PedidoIa`). O Rust põe a chave, prepara a imagem, chama o provedor e devolve só o texto da resposta. A chave nunca volta para o JS.

**Tech Stack:** Tauri 2, Rust (`keyring`, `reqwest`, `base64`, `image`), React 19, TypeScript strict, Zustand, zod 4, Vitest, cargo test.

**Spec:** `docs/superpowers/specs/2026-12-04-gerador-de-mapas-design.md` (seção 2, "Ler o banco"; "Onde fica cada parte"). Itens do banco real: `docs/plano.md`, Etapa 7.

**Revisado em 2026-12-19, depois da organização do banco.** O banco real agora fica em `mapas/battlemaps/<Local>/`: uma pasta por local, com as variações dentro, e a grade no nome da pasta quando se sabe. As versões com grade repetidas e as metades do Roll20 foram para `descartes/`. Por isso as Tarefas 1 e 2 ficaram mais simples:
- saíram as pastas de estrutura (`Com Grid`, `ROLL 20`…), o esconder versões e o botão "Mostrar todas as versões";
- o tamanho exato em pixels deixou de separar locais: o mesmo mapa aparece em resoluções diferentes (Acampamento de Verão, Base da Ordem, Rio da Peste). Agora quem separa é a proporção;
- os andares passaram a incluir "Térreo", "1 Andar" e "Porão" (Mansão do Caos).

## Global Constraints

- **Chave:**
  - só no Gerenciador de Credenciais do Windows (serviço `Croqui`, usuário = id do provedor);
  - nunca em arquivo, log, mensagem de erro, URL ou resposta de comando;
  - o JS só a envia uma vez, ao guardar, e limpa o campo em seguida;
  - nenhum comando devolve a chave.
- **Chamadas à IA:** todas saem do Rust. O Gemini recebe a chave no cabeçalho `x-goog-api-key`, nunca em `?key=` na URL.
- **Gasto:**
  - ler o banco nunca começa sozinho: sempre passa pela janela de confirmação, que diz quantos locais e imagens serão lidos e com qual provedor e modelo;
  - um local é lido uma vez só, mesmo com várias variações.
- **Respostas da IA:** sempre conferidas com `zod`. Resposta quebrada deixa o local "não lido" e mostra o erro.
- **Dependências novas, só estas três:**
  - `keyring = { version = "3", features = ["windows-native"] }`: cofre do Windows;
  - `reqwest = { version = "0.12", features = ["json"] }`: HTTP;
  - `base64 = "0.22"`: a imagem vai em base64 nos três provedores.
  
  Nenhuma dependência nova no npm.
- **Texto e visual:**
  - interface em português;
  - visual pelo design-system (`src/theme/tokens.css`, `src/components/ui/`), sem valor solto;
  - todo comando novo entra em `src/editor/comandos.ts`, com atalho, e num menu.
- **Banco de imagens (`mapas/`, `tokens/`, `descartes/`):** material comprado, nunca vai para o Git. `git add` sempre com caminhos explícitos, nunca `git add -A` / `git add .`.
- **Respostas gravadas:** os testes dos adaptadores usam JSON em `src-tauri/src/ia/gravadas/`, escritos a partir dos exemplos da documentação oficial de cada provedor. Ainda não há chave para gravar respostas reais.
- **Antes de dar uma tarefa por concluída:** `npx tsc --noEmit`, `npm run lint`, `npm test` e `cargo test` (em `src-tauri/`).
- **Ramo:** `etapa-7-ia-e-banco`, criado a partir do `main`.

## Review Focus

1. **Chave vazando:**
   - um erro de rede, um 401 ou uma resposta do provedor que repete o pedido não pode pôr a chave numa mensagem;
   - o Gemini não pode receber a chave na URL.
   
   Testes nas Tarefas 5 e 6.
2. **Ocupação com contagem errada:** a IA devolve 21 linhas em vez de 22, uma linha com 35 caracteres ou caracteres fora de `.#`.
   - Diferença de até 2 é corrigida com aviso.
   - Diferença maior vira erro, sem travar.
   
   Testes na Tarefa 7.
3. **Battlemap gigante (12.135 px):** não pode estourar a memória nem travar a interface. A preparação usa a mesma vez de espera das miniaturas (`precisa_esperar_a_vez`) e roda fora da thread principal. Teste do tamanho na Tarefa 4.
4. **Parar ou fechar no meio:** o que já foi lido fica salvo, e ao reabrir só os outros aparecem como "não lidos". Teste na Tarefa 8.
5. **Chave recusada (401) ou limite (429) no meio de 30 locais:** a leitura para na hora, em vez de errar 30 vezes. Teste na Tarefa 8.

---

## Decisões deste plano (o usuário pode mudar)

- **Provedor de imagem:** fica para a etapa "Gerar com IA". Aqui só se escolhe o provedor que lê o banco.
- **Modelo:**
  - o botão **Testar** lista os modelos que a chave pode usar, e o usuário escolhe um;
  - o Claude já vem com `claude-opus-5-5`;
  - Gemini e GPT não têm modelo padrão: os nomes mudam rápido, então o usuário escolhe da lista;
  - custo estimado com Opus 5.5: cerca de US$ 0,05 a 0,10 por local, ou US$ 3 a 5 para os ~52 locais de `mapas/battlemaps`.
- **Recusa do Claude:** com os modelos que aceitam, o pedido leva `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`). Se o modelo recusar ler um mapa, a própria API tenta de novo com outro modelo, sem outra chamada nossa.
- **Configuração da IA:** provedor escolhido e modelo de cada um ficam em `biblioteca.json` (campo `ia`), para aproveitar a fila de gravação que já existe. Só as leituras vão para `banco.json`.
- **Favoritos:** continuam em `biblioteca.json`, como hoje. A proposta falava em `banco.json`, mas mudar não traz ganho.
- **Leituras:** guardadas pelo `id` do local (texto), em vez do `hash` da proposta. O `id` é o que o plano da Etapa 8 vai citar.
- **Agrupar variações:**
  - mesmo local = mesma pasta, mesmo andar e mesma proporção (até 2% de diferença entre largura/altura);
  - a pasta do local é a pasta do arquivo dentro da pasta importada. Um arquivo solto na pasta importada usa o nome dela, para que importar só `battlemaps/Igreja 13x26` também funcione;
  - andar = `1A`, `2A`, `1 Andar`, `Térreo`, `Porão` ou `Subsolo` no nome do arquivo;
  - **erro conhecido:** no `Avião`, as versões por dentro e por fora do avião têm a mesma proporção e ficam juntas. Separar à mão fica para a tela Rever leitura (Etapa 8).
- **Versões com grade:** nada é escondido. O banco já foi limpo, e as versões `G_` que sobraram são as únicas daquela variação. A grade só pesa na escolha da imagem que a IA lê, que é sem grade sempre que houver uma.
- **Ocupação um pouco errada:** até 2 linhas ou colunas de diferença são corrigidas. Falta vira `#`, sobra é cortada, e o aviso fica na leitura. Mais que isso, o local fica "não lido".
- **Ordem da leitura:** um local por vez, sem paralelismo, para não bater no limite de uso. "Parar" espera o local atual terminar.
- **Imagem enviada:**
  - reduzida ao limite do Claude: lado maior até 2.576 px e até 4.784 blocos de 28 px;
  - margem de 32 px em cima e à esquerda, com os números das colunas e linhas;
  - linhas da grade em magenta, de 1 px;
  - JPEG com qualidade 85.

---

## Mapa de arquivos

| Arquivo | Papel |
|---|---|
| `src/model/sugerirGrade.ts` (mudar) | grade também pelo nome das pastas |
| `src/biblioteca/locais.ts` (novo) | agrupar variações em locais |
| `src/biblioteca/useLocais.ts` (novo) | hook: locais da categoria Mapas |
| `src-tauri/src/ia/mod.rs` (novo) | `Provedor`, `PedidoIa`, `Requisicao`, `ErroIa`, `enviar`, comandos |
| `src-tauri/src/ia/cofre.rs` (novo) | trait `Cofre`, `CofreWindows` (keyring), `CofreMemoria` (testes) |
| `src-tauri/src/ia/imagem.rs` (novo) | reduzir, desenhar grade e números, JPEG |
| `src-tauri/src/ia/claude.rs`, `gemini.rs`, `openai.rs` (novos) | adaptadores |
| `src-tauri/src/ia/gravadas/*.json` (novos) | respostas gravadas |
| `src-tauri/src/banco.rs` (novo) | `banco.json` |
| `src-tauri/src/biblioteca.rs` (mudar) | `Config.ia` |
| `src-tauri/src/lib.rs` (mudar) | registrar comandos e estado |
| `src/gerador/leitura.ts` (novo) | instruções, esquemas, pedido, conferir resposta |
| `src/platform/ia.ts`, `src/platform/banco.ts` (novos) | `invoke` dos comandos |
| `src/store/bancoStore.ts` (novo) | leituras, fila, progresso, parar |
| `src/store/bibliotecaStore.ts`, `src/platform/biblioteca.ts` (mudar) | `ia` na config; perguntar se quer ler após importar mapas |
| `src/dialogs/ConfiguracoesIa.tsx`, `src/dialogs/LerBanco.tsx` (+ `.module.css`) (novos) | janelas |
| `src/store/uiStore.ts`, `src/editor/comandos.ts`, `src/panels/BarraSuperior.tsx`, `src/panels/BarraStatus.tsx`, `src/App.tsx` (mudar) | diálogos, comandos, menu IA, progresso |

---

### Task 1: Grade pelo nome da pasta

**Files:**
- Modify: `src/model/sugerirGrade.ts`
- Test: `src/model/sugerirGrade.test.ts`

**Interfaces:**
- Produces: `sugerirGrade(larguraPx, alturaPx, arquivo)` com a mesma assinatura. Procura `NxM` primeiro no nome do arquivo e depois em cada pasta do caminho, da mais próxima para a mais distante, sempre com a mesma folga (`DISTORCAO_NOME`). Resultado com `origem: 'nome'`.

- [ ] **Step 1: Escrever os testes que falham**

Tamanhos reais de `mapas/battlemaps`:

```ts
const B = 'C:/Croqui/mapas/battlemaps';
it('lê a grade do nome da pasta quando o arquivo não tem', () => {
  // Base da Ordem 36x22: 8000 × 4980 px, ~222 px por quadrado
  expect(sugerirGrade(8000, 4980, `${B}/Base da Ordem 36x22/GL_BaseOrdem_Outono.jpg`))
    .toEqual({ colunas: 36, linhas: 22, origem: 'nome' });
});
it('pasta com a grade invertida também vale (imagem deitada)', () => {
  // Casa Dupla 14x18: a imagem é 4454 × 3435, então são 18 colunas e 14 linhas
  expect(sugerirGrade(4454, 3435, `${B}/Casa Dupla 14x18/G_InteriorCasaDupla_Noite.jpg`))
    .toEqual({ colunas: 18, linhas: 14, origem: 'nome' });
});
it('o nome do arquivo vale mais que o da pasta', () => {
  expect(sugerirGrade(3000, 2000, 'C:/Mapas/Taverna 30x20/Porão 15x10.jpg'))
    .toEqual({ colunas: 15, linhas: 10, origem: 'nome' });
});
it('pasta com tamanho que deformaria a imagem é ignorada', () => {
  // Base da Ordem 50x22: 7594 × 4782 não tem a proporção de 50 × 22
  expect(sugerirGrade(7594, 4782, `${B}/Base da Ordem 50x22/BaseOrdem.jpg`).origem).not.toBe('nome');
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/model/sugerirGrade.test.ts`
Expected: FAIL nos dois primeiros (`origem` vem `pixels` ou `estimativa`). O terceiro e o quarto já passam: eles garantem que nada piorou.

- [ ] **Step 3: Implementar**

`peloNome` recebe a lista de nomes candidatos: `[nomeDoArquivo(arquivo), ...pastas do caminho da mais próxima para a raiz]`. Divida por `/` e `\`. Atualize o comentário do topo do arquivo.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/model/sugerirGrade.test.ts`
Expected: PASS, incluindo os testes antigos.

- [ ] **Step 5: Commit**

```bash
git add src/model/sugerirGrade.ts src/model/sugerirGrade.test.ts
git commit -m "feat(grade): ler o tamanho da grade também pelo nome da pasta"
```

---

### Task 2: Locais — agrupar as variações de cada pasta

**Files:**
- Create: `src/biblioteca/locais.ts`, `src/biblioteca/useLocais.ts`
- Test: `src/biblioteca/locais.test.ts`

**Interfaces:**
- Consumes: `ItemBiblioteca` (`caminho`, `pasta`, `largura`, `altura`, `nome`), `normalizar` e `chaveDoCaminho` de `itens.ts`, `nomeDoArquivo` de `src/model/criar.ts`.
- Produces:

```ts
export type Variacao = { item: ItemBiblioteca; rotulo: string; comGrade: boolean };
export type Local = {
  id: string;            // ver "id" abaixo
  nome: string;          // última pasta do local (+ " " + andar); se outro local tiver o mesmo nome: `${nome} — ${nomeDoArquivo(representante)}`
  larguraPx: number;     // do representante
  alturaPx: number;
  representante: ItemBiblioteca; // a imagem que a IA lê
  variacoes: Variacao[];
};
export function pastaDoLocal(caminho: string, pastaRaiz: string): string;
export function andarDoArquivo(caminho: string): string | null;
export function temGrade(caminho: string): boolean;
export function agruparLocais(itens: ItemBiblioteca[]): Local[];   // ordenados por nome (localeCompare 'pt')
export function useLocais(): Local[]; // em useLocais.ts: itens prontos da categoria 'mapas' → agruparLocais (memoizado)
```

Regras (testadas abaixo):
- **`pastaDoLocal`:** o caminho da pasta do arquivo relativo à pasta raiz, com a caixa de letras original. Arquivo solto na raiz: o nome da pasta raiz.
- **`andarDoArquivo`:**
  - procura no nome do arquivo, sem extensão, um pedaço separado por `_`, `-`, espaço, começo ou fim;
  - o pedaço deve casar, sem diferenciar maiúsculas, com `\d+ ?andar`, `\d+a`, `t[ée]rreo`, `por[ãa]o` ou `subsolo`;
  - devolve o pedaço como está escrito (`1A`, `1 Andar`, `Térreo`); se nada casar, `null`;
  - para comparar andares, use `normalizar` sem espaços (`1 Andar` e `1andar` são o mesmo).
- **`temGrade`:** o nome do arquivo começa com `g_`, sem diferenciar maiúsculas (atenção: `gl_` **não** tem grade).
- **Agrupar:** percorra os itens ordenados por caminho. Cada item entra no primeiro grupo que tenha a mesma pasta do local (comparada com `chaveDoCaminho`), o mesmo andar e proporção parecida. Se nenhum servir, abre um grupo novo. Proporção parecida quer dizer `max(r, 1/r) - 1 <= 0.02`, com `r` = (largura/altura do item) ÷ (largura/altura do primeiro item do grupo).
- **Rótulo da variação:**
  - divida o nome nos separadores `_`, espaço e `-`;
  - tire os tokens `g`, `gl`, `ap` e `juntado`;
  - tire os tokens que aparecem em todas as variações do local (sem diferenciar maiúsculas);
  - junte com espaço;
  - se ficar vazio, ou se o local tiver uma variação só: `Padrão`.
- **Representante:**
  - só entre as variações sem grade (ou todas, se só houver com grade);
  - primeiro a que tem o token `dia`;
  - depois o rótulo mais curto;
  - por fim a ordem alfabética.
- **`id`:**
  - `chaveDoCaminho(pasta raiz) + '/' + normalizar(pasta do local)`;
  - com andar, acrescente `'|' + andar` (normalizado, sem espaços);
  - se a mesma pasta e andar tiverem mais de um grupo, acrescente `'|' + proporção do primeiro item com 2 casas` (`toFixed(2)`).
  
  Uma variação nova com a mesma proporção não muda o `id`.

- [ ] **Step 1: Escrever os testes que falham** (`src/biblioteca/locais.test.ts`)

Use um ajudante `item(caminho, largura, altura, pasta = 'C:/Croqui/mapas/battlemaps')` e nomes e tamanhos reais do banco. Abaixo, `B` é `C:/Croqui/mapas/battlemaps`.

```ts
it('variações de dia, noite e sangue viram um local só', () => {
  const locais = agruparLocais([
    item(`${B}/Estrada Tranquila/AP_Estrada_Dia.jpg`, 3000, 4200),
    item(`${B}/Estrada Tranquila/AP_Estrada_NoiteChuva.jpg`, 3000, 4200),
    item(`${B}/Estrada Tranquila/G_AP_Estrada_Dia_Sangue.jpg`, 3000, 4200),
  ]);
  expect(locais).toHaveLength(1);
  expect(locais[0].nome).toBe('Estrada Tranquila');
  expect(locais[0].representante.caminho).toMatch(/AP_Estrada_Dia\.jpg$/);
  expect(locais[0].variacoes.map((v) => v.rotulo).sort()).toEqual(['Dia', 'Dia Sangue', 'NoiteChuva']);
});
it('o mesmo mapa em outra resolução fica no mesmo local', () => {
  const locais = agruparLocais([
    item(`${B}/Base da Ordem 36x22/Base_da_Ordem_base.png`, 9083, 5654),
    item(`${B}/Base da Ordem 36x22/GL_BaseOrdem_Outono.jpg`, 8000, 4980),
  ]);
  expect(locais).toHaveLength(1);
});
it('andares viram locais diferentes', () => {
  const locais = agruparLocais([
    item(`${B}/Casa Destruída - Base Ocultista 22x23/GL_CasaDestruída_1A_Chuva_PA.jpg`, 5713, 6000),
    item(`${B}/Casa Destruída - Base Ocultista 22x23/GL_CasaDestruída_2A_Chuva_PF.jpg`, 5713, 6000),
  ]);
  expect(locais.map((l) => l.nome)).toEqual([
    'Casa Destruída - Base Ocultista 22x23 1A', 'Casa Destruída - Base Ocultista 22x23 2A',
  ]);
});
it('Térreo e 1 Andar também são andares', () => {
  const locais = agruparLocais([
    item(`${B}/Mansão do Caos/Mansão do Caos - 1 Andar.png`, 8460, 4959),
    item(`${B}/Mansão do Caos/Mansão do Caos - Térreo.png`, 8466, 4959),
  ]);
  expect(locais.map((l) => l.nome)).toEqual(['Mansão do Caos 1 Andar', 'Mansão do Caos Térreo']);
});
it('proporções diferentes na mesma pasta viram locais diferentes, com nome desempatado', () => {
  const locais = agruparLocais([
    item(`${B}/Acampamento de Verão - Casas/AP_Enfermaria.jpg`, 3384, 2053),
    item(`${B}/Acampamento de Verão - Casas/AP_Quarto_Tutores.jpg`, 1947, 2519),
    item(`${B}/Acampamento de Verão - Casas/AP_Quartos_Acampamento_2.jpg`, 1122, 1388),
  ]);
  expect(locais.map((l) => l.nome)).toEqual([
    'Acampamento de Verão - Casas — AP_Enfermaria',
    'Acampamento de Verão - Casas — AP_Quarto_Tutores',
    'Acampamento de Verão - Casas — AP_Quartos_Acampamento_2',
  ]);
  expect(new Set(locais.map((l) => l.id)).size).toBe(3);
});
it('arquivo solto na pasta importada usa o nome dela', () => {
  const raiz = `${B}/Igreja 13x26`;
  const [local] = agruparLocais([item(`${raiz}/igreja_base_luzes.jpg`, 2993, 6000, raiz)]);
  expect(local.nome).toBe('Igreja 13x26');
});
it('G_ tem grade e GL_ não', () => {
  expect(temGrade(`${B}/Praia/G_Praia_Dia.jpg`)).toBe(true);
  expect(temGrade(`${B}/Base da Ordem 36x22/GL_BaseOrdem_Outono.jpg`)).toBe(false);
});
it('o id não muda com a caixa de letras da pasta raiz', () => {
  const a = agruparLocais([item(`${B}/Cemitério/AP_Cemiterio_Noite.jpg`, 4500, 3009)]);
  const b = agruparLocais([item('c:/croqui/mapas/battlemaps/Cemitério/AP_Cemiterio_Noite.jpg', 4500, 3009, 'c:/croqui/mapas/battlemaps')]);
  expect(a[0].id).toBe(b[0].id);
});
it('uma variação nova não muda o id do local', () => {
  const um = agruparLocais([item(`${B}/Praia/Praia_Dia.jpg`, 4500, 3000)]);
  const dois = agruparLocais([item(`${B}/Praia/Praia_Dia.jpg`, 4500, 3000), item(`${B}/Praia/Praia_Noite.jpg`, 4500, 3000)]);
  expect(dois[0].id).toBe(um[0].id);
});
```

Teste também `andarDoArquivo`: `GL_CasaDestruída_1A_Chuva_PA.jpg` → `'1A'`, `Mansão do Caos - Térreo.png` → `'Térreo'`, `G_Porao_Igreja_SemArmario.jpg` → `'Porao'`, `AP_Estrada_Dia.jpg` → `null` e `Casa_Area.jpg` → `null` (`area` não é andar).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/biblioteca/locais.test.ts`
Expected: FAIL (`locais.ts` não existe).

- [ ] **Step 3: Implementar `locais.ts` e `useLocais.ts`**

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/biblioteca && npx tsc --noEmit && npm run lint`
Expected: PASS, sem erros.

- [ ] **Step 5: Commit**

```bash
git add src/biblioteca/locais.ts src/biblioteca/locais.test.ts src/biblioteca/useLocais.ts
git commit -m "feat(biblioteca): agrupar as variações de cada pasta de local"
```

---

### Task 3: Cofre de chaves e configuração da IA (Rust)

**Files:**
- Modify: `src-tauri/Cargo.toml` (`keyring`, `reqwest`, `base64`, com um comentário de uma linha justificando cada uma, como as outras)
- Create: `src-tauri/src/ia/mod.rs`, `src-tauri/src/ia/cofre.rs`
- Modify: `src-tauri/src/biblioteca.rs`, `src-tauri/src/lib.rs`, `src/platform/biblioteca.ts`, `src/store/bibliotecaStore.ts`
- Create: `src/platform/ia.ts`
- Test: em `cofre.rs`, `biblioteca.rs` e `src/store/bibliotecaStore.test.ts`

**Interfaces:**
- Produces (Rust):

```rust
// ia/mod.rs
#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Hash, Debug, PartialOrd, Ord)]
#[serde(rename_all = "lowercase")]
pub enum Provedor { Claude, Gemini, Openai }
impl Provedor { pub fn id(self) -> &'static str; pub fn nome(self) -> &'static str; pub const TODOS: [Provedor; 3]; }
// nome(): "Claude", "Gemini", "GPT"

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ErroIa { pub tipo: TipoErroIa, pub mensagem: String }
#[derive(Serialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum TipoErroIa { Chave, Limite, Rede, Recusa, Resposta, Outro }

// ia/cofre.rs
pub trait Cofre: Send + Sync {
    fn guardar(&self, provedor: Provedor, chave: &str) -> Result<(), String>;
    fn ler(&self, provedor: Provedor) -> Result<Option<String>, String>;
    fn apagar(&self, provedor: Provedor) -> Result<(), String>;
}
pub struct CofreWindows;                       // keyring::Entry::new("Croqui", provedor.id())
#[cfg(test)] pub struct CofreMemoria(/* Mutex<HashMap<Provedor, String>> */);
pub fn guardar_chave_em(cofre: &dyn Cofre, provedor: Provedor, chave: &str) -> Result<(), String>; // trim; vazia → "Cole a chave antes de guardar."
pub fn chaves_guardadas_em(cofre: &dyn Cofre) -> Vec<Provedor>;
// biblioteca.rs
#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct ConfigIa { pub provedor: Option<Provedor>, pub modelos: BTreeMap<String, String> } // chave = provedor.id()
// Config ganha: #[serde(default)] pub ia: ConfigIa
```

- Comandos Tauri:
  - `guardar_chave(provedor, chave) -> Result<(), String>`;
  - `apagar_chave(provedor) -> Result<(), String>`;
  - `chaves_guardadas() -> Vec<Provedor>`.
  
  Erros do keyring viram "Não foi possível usar o cofre de senhas do Windows.", sem detalhes.
- Produces (TS):

```ts
// platform/ia.ts
export type Provedor = 'claude' | 'gemini' | 'openai';
export const PROVEDORES: readonly Provedor[] = ['claude', 'gemini', 'openai'];
export const ROTULO_PROVEDOR: Record<Provedor, string> = { claude: 'Claude', gemini: 'Gemini', openai: 'GPT' };
export const MODELO_PADRAO: Partial<Record<Provedor, string>> = { claude: 'claude-opus-5-5' };
export type ErroIa = { tipo: 'chave' | 'limite' | 'rede' | 'recusa' | 'resposta' | 'outro'; mensagem: string };
export function eErroIa(valor: unknown): valor is ErroIa;
export function guardarChave(provedor: Provedor, chave: string): Promise<void>;
export function apagarChave(provedor: Provedor): Promise<void>;
export function chavesGuardadas(): Promise<Provedor[]>;
// platform/biblioteca.ts
export type ConfigIa = { provedor: Provedor | null; modelos: Partial<Record<Provedor, string>> };
// ConfigBiblioteca ganha `ia: ConfigIa`
// bibliotecaStore
ia: ConfigIa;                                   // config.ia ?? { provedor: null, modelos: {} }
definirIa: (mudanca: Partial<ConfigIa>) => void; // grava pela fila de sempre
modeloDe: (provedor: Provedor) => string | null; // modelos[provedor] ?? MODELO_PADRAO[provedor] ?? null
```

- [ ] **Step 1: Escrever os testes Rust que falham**
  - `cofre.rs`: `guardar_ler_e_apagar_na_memoria`, `chave_vazia_ou_so_espacos_e_recusada`, `chave_e_guardada_sem_espacos_nas_pontas`, `chaves_guardadas_lista_so_quem_tem_chave`.
  - `biblioteca.rs`: `config_sem_ia_le_padrao` (JSON antigo sem `ia` dá `provedor: None` e modelos vazios) e `config_ia_ida_e_volta_em_camel_case` (o JSON tem `"ia":{"provedor":"claude","modelos":{"claude":"claude-opus-5-5"}}`).

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd src-tauri && cargo test cofre:: biblioteca::`
Expected: erro de compilação (os módulos e tipos não existem).

- [ ] **Step 3: Implementar**

`Provedor`, `ErroIa`, o cofre, `ConfigIa`, os três comandos e o registro em `lib.rs` (`mod ia;`).

- [ ] **Step 4: Rodar e ver passar**

Run: `cd src-tauri && cargo test`
Expected: PASS, todos.

- [ ] **Step 5: Lado TS, com teste primeiro**

Em `bibliotecaStore.test.ts`:
- `iniciar` com config sem `ia` deixa `ia` = `{ provedor: null, modelos: {} }`;
- `definirIa({ provedor: 'claude' })` grava a config com o `ia` novo;
- `modeloDe('claude')` sem modelo salvo é `'claude-opus-5-5'`;
- `modeloDe('gemini')` sem modelo salvo é `null`.

Siga o jeito que o arquivo já simula `platform/biblioteca`.

Run: `npx vitest run src/store/bibliotecaStore.test.ts`
Expected: FAIL; depois de implementar `platform/ia.ts`, `ConfigIa` e o store, PASS.

- [ ] **Step 6: Commit**

```bash
git add src-tauri/Cargo.toml src-tauri/Cargo.lock src-tauri/src/ia/mod.rs src-tauri/src/ia/cofre.rs src-tauri/src/biblioteca.rs src-tauri/src/lib.rs src/platform/ia.ts src/platform/biblioteca.ts src/store/bibliotecaStore.ts src/store/bibliotecaStore.test.ts
git commit -m "feat(ia): chaves no cofre do Windows e configuração do provedor"
```

---

### Task 4: Imagem para a IA — reduzida, com grade numerada

**Files:**
- Create: `src-tauri/src/ia/imagem.rs`
- Modify: `src-tauri/src/biblioteca.rs` (`precisa_esperar_a_vez`, `abrir_leitor` e o semáforo das imagens grandes passam a `pub(crate)`, se ainda não forem)

**Interfaces:**
- Produces:

```rust
pub const MARGEM: u32 = 32;
/// Tamanho do miolo (sem a margem) para que miolo + margem caiba em 2576 px no lado maior
/// e em 4784 blocos de 28 px (ceil(l/28) * ceil(a/28)). Imagem que já cabe não cresce.
pub fn tamanho_reduzido(largura: u32, altura: u32) -> (u32, u32);
pub fn desenhar_grade(img: &mut image::RgbImage, colunas: u32, linhas: u32); // img já inclui a margem
pub fn preparar_para_ia(caminho: &Path, colunas: u32, linhas: u32) -> Result<Vec<u8>, String>; // JPEG q85
```

Desenho:
- fundo da margem `#000000`;
- linhas da grade magenta `#FF00FF`, de 1 px, nas bordas de cada quadrado do miolo;
- números brancos com uma fonte de bitmap 3×5 embutida (`const DIGITOS: [[u8; 5]; 10]`), escala 2;
- a coluna `c` (a partir de 0) leva número centralizado na margem de cima se a largura do quadrado for ≥ 24 px ou se `c % 5 == 0`; as linhas, na margem da esquerda, com a mesma regra.

Antes de decodificar, `preparar_para_ia` espera a vez como `criar_miniatura` (imagens grandes, uma de cada vez). Erros em português: "Não foi possível abrir a imagem do mapa."

- [ ] **Step 1: Escrever os testes que falham**

```rust
#[test] fn imagem_pequena_nao_cresce() { assert_eq!(tamanho_reduzido(800, 600), (800, 600)); }
#[test] fn battlemap_gigante_cabe_no_limite() {
    let (l, a) = tamanho_reduzido(12135, 7416);
    let (lt, at) = (l + MARGEM, a + MARGEM);
    assert!(lt.max(at) <= 2576);
    assert!(lt.div_ceil(28) * at.div_ceil(28) <= 4784);
    assert!((l as f64 / a as f64 - 12135.0 / 7416.0).abs() < 0.01); // mantém a proporção
    assert!(l > 2000);                                               // não reduz demais
}
#[test] fn imagem_em_pe_tambem_cabe() { /* 5500 x 9000: mesmas três checagens */ }
#[test] fn grade_desenha_linhas_nas_bordas_dos_quadrados() {
    // miolo 100x50 + margem, 4 colunas x 2 linhas: pixel (MARGEM + 25, MARGEM + 10) é magenta,
    // pixel (MARGEM + 12, MARGEM + 10) continua com a cor original
}
#[test] fn margem_tem_numeros() { /* algum pixel branco na faixa de cima, acima da coluna 0 */ }
#[test] fn preparar_devolve_jpeg_com_margem() {
    // PNG 400x300 gerado em tempfile → decodifica o JPEG devolvido → 432 x 332
}
#[test] fn preparar_arquivo_quebrado_da_erro_em_portugues() { /* "Não foi possível abrir a imagem do mapa." */ }
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd src-tauri && cargo test ia::imagem`
Expected: erro de compilação (o módulo não existe).

- [ ] **Step 3: Implementar**

`tamanho_reduzido` por busca binária na largura do miolo, como a `resized_size` da documentação do Claude, considerando a margem. Redimensione com `image::imageops::FilterType::Triangle`.

- [ ] **Step 4: Rodar e ver passar**

Run: `cd src-tauri && cargo test ia::imagem`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/ia/imagem.rs src-tauri/src/ia/mod.rs src-tauri/src/biblioteca.rs
git commit -m "feat(ia): imagem reduzida com grade numerada para a IA ler"
```

---

### Task 5: Pedido neutro, adaptador do Claude e envio

**Files:**
- Create: `src-tauri/src/ia/claude.rs`
- Create: `src-tauri/src/ia/gravadas/claude_ok.json`, `claude_recusa.json`, `claude_cortada.json`, `claude_401.json`, `claude_modelos.json`
- Modify: `src-tauri/src/ia/mod.rs`, `src-tauri/src/lib.rs`, `src/platform/ia.ts`

**Interfaces:**
- Consumes: `Provedor`, `ErroIa`, `Cofre` (Task 3), `preparar_para_ia` (Task 4).
- Produces:

```rust
// ia/mod.rs
#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PedidoIa {
    pub provedor: Provedor,
    pub modelo: String,
    pub instrucoes: String,              // vai como system / instructions
    pub texto: String,                   // mensagem do usuário
    pub imagem: Option<ImagemDoPedido>,
    pub esquema: serde_json::Value,      // JSON Schema da resposta
}
#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImagemDoPedido { pub caminho: String, pub colunas: u32, pub linhas: u32 }
pub struct Requisicao { pub metodo: &'static str, pub url: String, pub cabecalhos: Vec<(String, String)>, pub corpo: Option<serde_json::Value> }
pub const MAX_TOKENS: u32 = 16000;
pub const TEMPO_LIMITE: Duration = Duration::from_secs(180);
/// 401/403 → Chave ("A chave do {nome} foi recusada. Confira em Configurações de IA."),
/// 429 → Limite ("O {nome} recusou por limite de uso. Espere um pouco e tente de novo."),
/// 500..=599 e 529 → Outro ("O {nome} está fora do ar ou sobrecarregado. Tente de novo mais tarde."),
/// outro → Resposta ("O {nome} respondeu com erro {status}: {mensagem do provedor, até 200 caracteres}").
pub fn erro_por_status(provedor: Provedor, status: u16, mensagem_do_provedor: &str) -> ErroIa;
async fn enviar(req: Requisicao, provedor: Provedor) -> Result<(u16, String), ErroIa>; // reqwest; falha de rede → Rede "Sem conexão com o {nome}. Confira a internet." (sem o texto do erro do reqwest)
// comandos
#[tauri::command] async fn testar_ia(provedor: Provedor) -> Result<Vec<String>, ErroIa>;  // sem chave → Chave "Guarde a chave do {nome} antes de testar."
#[tauri::command] async fn pedir_ia(pedido: PedidoIa) -> Result<String, ErroIa>;          // imagem: extensão de imagem e arquivo existente, senão Outro "A imagem do mapa não foi encontrada."

// ia/claude.rs
pub fn montar(pedido: &PedidoIa, chave: &str, imagem_b64: Option<&str>) -> Requisicao;
pub fn ler(status: u16, corpo: &str) -> Result<String, ErroIa>;
pub fn requisicao_modelos(chave: &str) -> Requisicao;
pub fn ler_modelos(status: u16, corpo: &str) -> Result<Vec<String>, ErroIa>;
```

- Pedido do Claude (formato conferido na documentação atual): `POST https://api.anthropic.com/v1/messages`.
  - Cabeçalhos: `x-api-key`, `anthropic-version: 2026-10-21`, `content-type: application/json`.
  - Corpo:

    ```json
    {"model": "…", "max_tokens": 16000, "system": "<instrucoes>",
     "messages": [{"role": "user", "content": [
       {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": "<b64>"}},
       {"type": "text", "text": "<texto>"}]}],
     "output_config": {"format": {"type": "json_schema", "schema": <esquema>}}}
    ```

  - Para modelos em `const COM_FALLBACK: [&str; 5] = ["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"]`, acrescente o cabeçalho `anthropic-beta: server-side-fallback-2026-07-01` e `"fallbacks": "default"` no corpo.
- Resposta do Claude:
  - o texto é a concatenação dos blocos `type: "text"`, ignorando `thinking` e `fallback`;
  - `stop_reason: "refusal"` → Recusa "O Claude recusou ler este mapa.";
  - `"max_tokens"` → Resposta "A resposta do Claude veio cortada.".
- Modelos: `GET https://api.anthropic.com/v1/models?limit=100`, com os mesmos cabeçalhos menos o content-type. Devolva os `data[].id` na ordem recebida.

- [ ] **Step 1: Escrever os testes que falham** (em `claude.rs`, lendo as gravadas com `include_str!("gravadas/…")`)
  - `montar_poe_a_chave_so_no_cabecalho`: `x-api-key` = chave; a URL e o corpo serializado não contêm a chave.
  - `montar_manda_imagem_antes_do_texto_e_o_esquema`: confere `messages[0].content[0].type == "image"`, `[1].text`, `output_config.format.schema == pedido.esquema` e `system`.
  - `opus_5_5_leva_fallback_e_haiku_nao`: com `claude-opus-5-5` há o cabeçalho beta e `fallbacks: "default"`; com `claude-haiku-5-5`, nenhum dos dois.
  - `ler_resposta_ok_devolve_o_texto_json`: `claude_ok.json` traz um bloco `thinking` e um `text` com JSON; devolve só o JSON.
  - `ler_recusa_vira_erro_de_recusa` e `ler_cortada_vira_erro_de_resposta`.
  - `ler_401_vira_erro_de_chave`.
  - `ler_modelos_devolve_os_ids`.
  
  Em `mod.rs`:
  - `erro_por_status_cobre_401_429_529_e_400`;
  - `nenhuma_mensagem_de_erro_contem_a_chave`: para cada status em [400, 401, 403, 429, 500, 529], com uma mensagem do provedor que contém `"sk-ant-SEGREDO"`, `erro_por_status(...).mensagem` não contém `SEGREDO`. Corte e limpe qualquer trecho com `sk-` ou `AIza` da mensagem do provedor antes de usá-la.

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd src-tauri && cargo test ia::`
Expected: erro de compilação.

- [ ] **Step 3: Implementar**

O núcleo em `mod.rs`, `claude.rs`, as gravadas, `enviar`, os dois comandos e o registro em `lib.rs`.

`pedir_ia`:
1. lê a chave do `CofreWindows`;
2. prepara a imagem em `spawn_blocking`;
3. codifica em base64;
4. chama `montar`, depois `enviar`, depois `ler` do adaptador do provedor (um `match pedido.provedor`; nesta tarefa, Gemini e GPT devolvem Outro "Ainda não disponível.").

- [ ] **Step 4: Rodar e ver passar**

Run: `cd src-tauri && cargo test`
Expected: PASS, todos.

- [ ] **Step 5: TS**

Em `platform/ia.ts`:

```ts
export type PedidoIa = { provedor: Provedor; modelo: string; instrucoes: string; texto: string; imagem: { caminho: string; colunas: number; linhas: number } | null; esquema: unknown };
export function testarIa(provedor: Provedor): Promise<string[]>;
export function pedirIa(pedido: PedidoIa): Promise<string>;
```

O `invoke` rejeita com o `ErroIa` do Rust. Se o valor rejeitado não for `ErroIa`, embrulhe como `{ tipo: 'outro', mensagem: mensagemDe(erro) }`.

Run: `npx tsc --noEmit`
Expected: sem erros.

- [ ] **Step 6: Commit**

```bash
git add src-tauri/src/ia src-tauri/src/lib.rs src/platform/ia.ts
git commit -m "feat(ia): pedido neutro, adaptador do Claude e envio pelo Rust"
```

---

### Task 6: Adaptadores do Gemini e do GPT

**Files:**
- Create: `src-tauri/src/ia/gemini.rs`, `src-tauri/src/ia/openai.rs`
- Create: `src-tauri/src/ia/gravadas/gemini_ok.json`, `gemini_cortada.json`, `gemini_modelos.json`, `openai_ok.json`, `openai_incompleta.json`, `openai_modelos.json`
- Modify: `src-tauri/src/ia/mod.rs` (os `match` passam a usar os dois)

**Interfaces:**
- Produces: as mesmas quatro funções do Claude (`montar`, `ler`, `requisicao_modelos`, `ler_modelos`) em cada módulo.

- [ ] **Step 1: Conferir os formatos na documentação oficial**

Leia a documentação oficial atual:
- Gemini: `generateContent` com imagem inline e saída em JSON Schema; `models.list`;
- OpenAI: Responses API com imagem e `text.format` `json_schema`; `GET /v1/models`.

O formato esperado está abaixo. Se a documentação disser outra coisa, vale a documentação. Registre a diferença como `Ruling:` no ledger.

- Gemini:
  - `POST https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent`;
  - cabeçalho `x-goog-api-key`;
  - corpo `{"systemInstruction":{"parts":[{"text":…}]},"contents":[{"role":"user","parts":[{"inlineData":{"mimeType":"image/jpeg","data":…}},{"text":…}]}],"generationConfig":{"responseMimeType":"application/json","responseJsonSchema":<esquema>,"maxOutputTokens":16000}}`;
  - texto = soma de `candidates[0].content.parts[].text`;
  - `finishReason: "MAX_TOKENS"` → Resposta "A resposta do Gemini veio cortada.";
  - `"SAFETY"` → Recusa;
  - modelos: `GET …/v1beta/models?pageSize=1000`; devolva os `name` sem o prefixo `models/`, só os que começam com `gemini-` e têm `generateContent` em `supportedGenerationMethods`.
- OpenAI:
  - `POST https://api.openai.com/v1/responses`;
  - `Authorization: Bearer`;
  - corpo `{"model":…,"instructions":…,"input":[{"role":"user","content":[{"type":"input_image","image_url":"data:image/jpeg;base64,…"},{"type":"input_text","text":…}]}],"text":{"format":{"type":"json_schema","name":"leitura","schema":<esquema>,"strict":true}},"max_output_tokens":16000}`;
  - texto = os `output[].content[]` de tipo `output_text`;
  - `status: "incomplete"` → Resposta "A resposta do GPT veio cortada.";
  - conteúdo `refusal` → Recusa;
  - modelos: `GET /v1/models`; devolva os `data[].id` que começam com `gpt-` e não contêm `audio`, `realtime`, `transcribe`, `tts`, `image` nem `search`, em ordem alfabética decrescente.

- [ ] **Step 2: Escrever os testes que falham** (os mesmos casos do Claude, mais estes)
  - `gemini_chave_vai_no_cabecalho_e_nao_na_url`: a URL não contém a chave nem `key=`;
  - `gemini_modelos_filtra_quem_nao_gera_conteudo`;
  - `openai_modelos_filtra_audio_e_ordena`;
  - `openai_chave_so_no_authorization`.

- [ ] **Step 3: Rodar e ver falhar**

Run: `cd src-tauri && cargo test ia::`
Expected: erro de compilação.

- [ ] **Step 4: Implementar os dois módulos e ligar nos `match`**

- [ ] **Step 5: Rodar e ver passar**

Run: `cd src-tauri && cargo test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src-tauri/src/ia
git commit -m "feat(ia): adaptadores do Gemini e do GPT"
```

---

### Task 7: Leitura — instruções, esquema e conferência da resposta (TS)

**Files:**
- Create: `src/gerador/leitura.ts`
- Test: `src/gerador/leitura.test.ts`

**Interfaces:**
- Consumes: `Local` (Task 2), `sugerirGrade` e `SugestaoGrade` (Task 1), `PedidoIa` e `Provedor` (Task 5), `normalizar` de `itens.ts`, `resumirErros` de `src/projeto/arquivo.ts`.
- Produces:

```ts
export const esquemaRespostaLeitura = z.strictObject({
  descricao: z.string(),
  etiquetas: z.array(z.string()),
  comodos: z.array(z.strictObject({ nome: z.string(), x: z.int(), y: z.int(), w: z.int(), h: z.int() })),
  ocupacao: z.array(z.string()),
  passagens: z.array(z.enum(['norte', 'sul', 'leste', 'oeste'])),
});
/** JSON Schema da resposta, aceito pelo modo estrito dos três provedores (sem min/max, sem formatos). */
export const ESQUEMA_RESPOSTA_JSON: unknown; // z.toJSONSchema(esquemaRespostaLeitura)
export const esquemaLeitura = esquemaRespostaLeitura.extend({
  id: z.string(), arquivo: z.string(), larguraPx: z.int(), alturaPx: z.int(),
  grade: z.strictObject({ colunas: z.int(), linhas: z.int(), origem: z.enum(['nome', 'pixels', 'estimativa']) }),
  provedor: z.enum(['claude', 'gemini', 'openai']), modelo: z.string(), lidoEm: z.int(), avisos: z.array(z.string()),
});
export type LeituraMapa = z.infer<typeof esquemaLeitura>;
export const INSTRUCOES_LEITURA: string;
export function gradeDoLocal(local: Local): SugestaoGrade;
export function montarPedidoLeitura(local: Local, provedor: Provedor, modelo: string): PedidoIa;
export function lerRespostaLeitura(
  texto: string, local: Local, extras: { provedor: Provedor; modelo: string; agora: number },
): { leitura: LeituraMapa } | { erro: string };
```

- **`INSTRUCOES_LEITURA`** (texto exato; o implementador não muda o conteúdo):

  > Você lê battlemaps de RPG vistos de cima para um programa que posiciona peças. A imagem tem uma grade magenta desenhada por cima; os números na margem de cima são as colunas e os da esquerda são as linhas, começando em 0 no canto superior esquerdo. Responda só com o JSON pedido.
  > - descricao: uma ou duas frases em português sobre o lugar.
  > - etiquetas: até 12 palavras em português, minúsculas, sem acento (interior, exterior, porao, igreja, floresta, sombrio, ritual, sangue...).
  > - comodos: cada ambiente com nome curto em português e o retângulo que ele ocupa, em quadrados da grade: x e y do canto superior esquerdo, w de largura e h de altura.
  > - ocupacao: uma linha de texto para cada linha da grade, de cima para baixo, com um caractere por coluna: "." onde uma peça pode ficar (chão livre, tapete, grama) e "#" onde não pode (parede, móvel grande, árvore, água funda, fora do mapa).
  > - passagens: os lados da imagem por onde o lugar continua (estrada, corredor ou porta saindo pela borda).

- **`montarPedidoLeitura`:**
  - `texto` = `Este mapa tem ${colunas} colunas e ${linhas} linhas. A ocupacao precisa ter exatamente ${linhas} linhas de ${colunas} caracteres.`;
  - `imagem` = representante + grade;
  - `esquema` = `ESQUEMA_RESPOSTA_JSON`.
- **`lerRespostaLeitura`, nesta ordem:**
  1. `JSON.parse`; se falhar: erro "A IA não devolveu um JSON válido."
  2. `zod`; se falhar: erro "A resposta da IA não tem o formato esperado: " + `resumirErros`.
  3. Ocupação:
     - se a contagem de linhas ou de colunas diferir da grade em mais de 2, erro "A ocupação veio com {n} linhas de até {m} caracteres; o mapa tem {linhas} × {colunas}.";
     - se a diferença for de até 2, complete com `#` ou corte o que sobra, com o aviso "Ocupação ajustada ao tamanho da grade.";
     - todo caractere diferente de `.` vira `#`, com o aviso "Caracteres estranhos na ocupação viraram parede.";
     - se não sobrar nenhum `.`, erro "A IA marcou o mapa inteiro como parede."
  4. Cômodos: corte cada um para dentro da grade e descarte os que ficarem com `w` ou `h` ≤ 0.
  5. Etiquetas: `normalizar`, `trim`, sem repetidas, no máximo 12.
  6. Passagens: sem repetidas.
  7. Monte a `LeituraMapa`: `id` do local, `arquivo` do representante, `grade` com `origem`, `lidoEm` = `agora`.

- [ ] **Step 1: Escrever os testes que falham**
  - `resposta certa vira leitura com o id do local e a grade`;
  - `JSON inválido vira erro`;
  - `campo faltando vira erro com o nome do campo`;
  - `uma linha a menos é completada com parede e avisa`;
  - `coluna a mais é cortada`;
  - `três linhas a menos vira erro`;
  - `caractere estranho vira parede e avisa`;
  - `tudo parede vira erro`;
  - `cômodo saindo da grade é cortado e cômodo fora some`;
  - `etiquetas ficam sem acento, sem repetidas e no máximo 12`;
  - `ESQUEMA_RESPOSTA_JSON não tem additionalProperties liberado`: percorra o objeto; todo `type: 'object'` tem `additionalProperties: false` e todas as propriedades em `required`;
  - `montarPedidoLeitura usa o representante e diz linhas e colunas no texto`;
  - `esquemaLeitura recusa leitura antiga sem id`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/gerador/leitura.test.ts`
Expected: FAIL (o módulo não existe).

- [ ] **Step 3: Implementar**

Se `z.toJSONSchema` gerar campos que o modo estrito recusa (`$schema`, `minLength` etc.), remova-os numa função `limparEsquema`, coberta pelo teste do esquema.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/gerador/leitura.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/gerador/leitura.ts src/gerador/leitura.test.ts
git commit -m "feat(gerador): pedido de leitura do mapa e conferência da resposta da IA"
```

---

### Task 8: `banco.json` e a fila de leitura

**Files:**
- Create: `src-tauri/src/banco.rs`
- Modify: `src-tauri/src/lib.rs`
- Create: `src/platform/banco.ts`, `src/store/bancoStore.ts`
- Test: em `banco.rs` e `src/store/bancoStore.test.ts`

**Interfaces:**
- Consumes: `LeituraMapa`, `esquemaLeitura`, `montarPedidoLeitura`, `lerRespostaLeitura` (Task 7); `pedirIa`, `eErroIa` (Task 5); `Local` (Task 2); `useBibliotecaStore.getState().ia` e `modeloDe` (Task 3); `avisarErro` e os toasts de `avisoStore`.
- Produces (Rust):

```rust
#[derive(Serialize, Deserialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Banco { #[serde(default = "um")] pub versao: u32, #[serde(default)] pub leituras: BTreeMap<String, serde_json::Value> }
pub fn ler_banco_de(arquivo: &Path) -> Result<Banco, String>;   // ausente → vazio; JSON quebrado → guardado ao lado como na config, e vazio
pub fn salvar_leitura_em(arquivo: &Path, id: &str, leitura: serde_json::Value) -> Result<(), String>; // lê, insere, grava .tmp + rename
pub fn esquecer_leitura_em(arquivo: &Path, id: &str) -> Result<(), String>;
// comandos: ler_banco, salvar_leitura(id, leitura), esquecer_leitura(id)
// banco.json fica na mesma pasta de biblioteca.json; um Mutex<()> no estado do app serializa as gravações
```

- Produces (TS):

```ts
// platform/banco.ts
export function lerBanco(): Promise<{ versao: number; leituras: Record<string, unknown> }>;
export function salvarLeitura(id: string, leitura: LeituraMapa): Promise<void>;
export function esquecerLeitura(id: string): Promise<void>;
// store/bancoStore.ts
export type ProgressoLeitura = { total: number; feitos: number; atual: string | null; parando: boolean };
type BancoStore = {
  leituras: Record<string, LeituraMapa>;   // só as válidas pelo esquemaLeitura
  carregado: boolean;
  erros: Record<string, string>;           // id do local → mensagem; só na memória
  progresso: ProgressoLeitura | null;      // null = parado
  carregar: () => Promise<void>;
  lerLocais: (locais: Local[]) => Promise<void>;
  parar: () => void;
};
export function naoLidos(locais: Local[], leituras: Record<string, LeituraMapa>): Local[];
```

`lerLocais`:
1. Sem `ia.provedor` ou sem `modeloDe(provedor)`: `avisarErro("Escolha o provedor e o modelo em Configurações de IA.")` e sai.
2. Já lendo: ignora a chamada.
3. Para cada local, em sequência:
   - `atual` = nome do local;
   - `pedirIa(montarPedidoLeitura(...))`, depois `lerRespostaLeitura`, depois `salvarLeitura`, depois `leituras[id]`;
   - em caso de erro, `erros[id]` recebe a mensagem;
   - um `ErroIa` de tipo `chave` ou `limite` interrompe a fila e mostra a mensagem;
   - antes de cada local, confere `parando`.
4. No fim, toast:
   - "{n} locais lidos", ou "{n} lidos, {m} com erro";
   - se parou: "Leitura parada: {n} locais lidos.".
   
   Depois, `progresso = null`.

- [ ] **Step 1: Escrever os testes Rust que falham**
  - `banco_ausente_e_vazio`;
  - `salvar_e_ler_de_novo_guarda_a_leitura`;
  - `salvar_outra_leitura_mantem_a_primeira`;
  - `banco_corrompido_e_guardado_ao_lado_e_volta_vazio`;
  - `esquecer_tira_so_aquela_leitura`.

- [ ] **Step 2: Rodar, ver falhar, implementar, ver passar**

Run: `cd src-tauri && cargo test banco::`
Expected: primeiro erro de compilação; depois PASS.

- [ ] **Step 3: Escrever os testes TS que falham** (`vi.mock('../platform/ia')` e `vi.mock('../platform/banco')`, com locais de fábrica)
  - `carregar ignora leituras inválidas`;
  - `lê os locais em sequência e salva cada leitura`;
  - `resposta quebrada deixa o local com erro e segue para o próximo`;
  - `chave recusada para a fila na hora`: 3 locais, o primeiro rejeita `{tipo:'chave'}`; `pedirIa` é chamado 1 vez;
  - `limite de uso também para`;
  - `parar mantém o que já foi lido`: `parar()` durante o 2º de 3 locais; o 2º termina e é salvo, o 3º não é pedido;
  - `sem provedor não pede nada e avisa`;
  - `naoLidos tira os que já têm leitura`.

- [ ] **Step 4: Rodar e ver falhar**

Run: `npx vitest run src/store/bancoStore.test.ts`
Expected: FAIL (o módulo não existe).

- [ ] **Step 5: Implementar `platform/banco.ts` e `bancoStore.ts`**

Chame `carregar()` na inicialização, no mesmo lugar onde `useBibliotecaStore.getState().iniciar()` é chamado.

- [ ] **Step 6: Rodar e ver passar**

Run: `npx vitest run src/store && cd src-tauri && cargo test`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src-tauri/src/banco.rs src-tauri/src/lib.rs src/platform/banco.ts src/store/bancoStore.ts src/store/bancoStore.test.ts
git add <arquivo onde carregar() foi ligado>
git commit -m "feat(banco): guardar as leituras em banco.json e ler os locais em fila"
```

---

### Task 9: Janela Configurações de IA

**Files:**
- Create: `src/dialogs/ConfiguracoesIa.tsx`, `src/dialogs/ConfiguracoesIa.module.css`
- Modify: `src/store/uiStore.ts`, `src/editor/comandos.ts`, `src/panels/BarraSuperior.tsx`, `src/App.tsx`
- Test: `src/store/uiStore.test.ts`, `src/editor/comandos.test.ts`

**Interfaces:**
- Consumes: `guardarChave`, `apagarChave`, `chavesGuardadas`, `testarIa`, `ROTULO_PROVEDOR`, `PROVEDORES`, `MODELO_PADRAO` (Tasks 3 e 5); `ia`, `definirIa`, `modeloDe` (Task 3).
- Produces:
  - `Dialogo` ganha `{ tipo: 'configuracoesIa' }` e `{ tipo: 'lerBanco' }` (este é usado na Task 10);
  - `abrirConfiguracoesIa()` e `abrirLerBanco()`;
  - comandos `configuracoesIa` (rótulo "Configurações de IA…", atalho `Ctrl+,`, ícone `Settings`) e `lerBanco` (rótulo "Ler o banco com IA…", atalho `Ctrl+Shift+L`, ícone `ScanSearch`);
  - menu novo `IA` em `BarraSuperior`, depois de Editar, com os grupos `[['lerBanco'], ['configuracoesIa']]`.

- [ ] **Step 1: Escrever os testes que falham**
  - `uiStore`: `abrirConfiguracoesIa` abre `{tipo:'configuracoesIa'}` e `abrirLerBanco` abre `{tipo:'lerBanco'}`;
  - `comandos`: `configuracoesIa` e `lerBanco` existem, com os atalhos acima, e o atalho não repete o de outro comando (se já houver teste de atalhos únicos, ele cobre).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/store/uiStore.test.ts src/editor/comandos.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar store, comandos e menu; rodar e ver passar**

Run: `npx vitest run src/store/uiStore.test.ts src/editor/comandos.test.ts`
Expected: PASS.

- [ ] **Step 4: A janela** (usar `design-system` e `frontend-design`; `Modal`, `Button`, `Input`, `Select`, `Campo`)

- **Uma seção por provedor.** Nome e situação: "Chave guardada" (cor de sucesso) ou "Sem chave" (texto suave).
  - **Sem chave:** `Input type="password"` (placeholder "Cole a chave aqui") + botão "Guardar". Ao guardar: limpa o campo, atualiza a situação e mostra o toast "Chave do {nome} guardada no cofre do Windows.".
  - **Com chave:**
    - botão "Testar": mostra "Testando…" e, se der certo, enche o Select de modelos e mostra o toast "Conexão com o {nome} funcionando."; se der errado, mostra a mensagem do `ErroIa` em linha, com a cor de perigo;
    - botão "Trocar chave": mostra o campo de novo;
    - botão "Apagar" (danger): apaga e limpa o modelo e, se era o provedor escolhido, também o provedor.
  - **Select "Modelo":** opções = os modelos do último Testar, mais o modelo salvo, se houver. Ao escolher: `definirIa({ modelos: { ...modelos, [p]: m } })`. Sem opções: dica "Clique em Testar para ver os modelos.".
- **Rodapé:**
  - Select "Ler o banco com", só com os provedores que têm chave;
  - o texto "A chave fica no Gerenciador de Credenciais do Windows e não sai do Croqui, a não ser para o próprio provedor. Os mapas lidos são enviados ao provedor escolhido, e cada leitura gasta da sua conta nele.";
  - os endereços onde pegar cada chave, em texto: console.anthropic.com, aistudio.google.com, platform.openai.com;
  - botão "Fechar".
- **Ao abrir:** chama `chavesGuardadas()`, mostrando `Loading` enquanto espera e `ErrorState` com "Tentar de novo" se falhar.

Run: `npx tsc --noEmit && npm run lint`
Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add src/dialogs/ConfiguracoesIa.tsx src/dialogs/ConfiguracoesIa.module.css src/store/uiStore.ts src/store/uiStore.test.ts src/editor/comandos.ts src/editor/comandos.test.ts src/panels/BarraSuperior.tsx src/App.tsx
git commit -m "feat(ia): janela Configurações de IA e menu IA"
```

---

### Task 10: Janela Ler o banco, progresso e pergunta ao importar

**Files:**
- Create: `src/dialogs/LerBanco.tsx`, `src/dialogs/LerBanco.module.css`
- Modify: `src/panels/BarraStatus.tsx`, `src/store/bibliotecaStore.ts`, `src/App.tsx`, `src/components/ui/Estados.tsx` (só se não houver barra de progresso)
- Test: `src/store/bibliotecaStore.test.ts`

**Interfaces:**
- Consumes: `useLocais` (Task 2); `bancoStore` e `naoLidos` (Task 8); `ia` e `modeloDe` (Task 3); `abrirConfiguracoesIa` e `abrirLerBanco` (Task 9); `importarPasta` de `bibliotecaStore`.
- Produces: depois de importar uma pasta da categoria `mapas` com sucesso, se `ia.provedor` estiver definido e a pasta trouxer pelo menos um local não lido, `importarPasta` chama `useUiStore.getState().abrirLerBanco()`.

- [ ] **Step 1: Escrever os testes que falham** (`bibliotecaStore.test.ts`)
  - `importar pasta de mapas com provedor configurado abre Ler o banco`;
  - `sem provedor não abre`;
  - `pasta de tokens não abre`.

- [ ] **Step 2: Rodar, ver falhar, implementar, ver passar**

Run: `npx vitest run src/store/bibliotecaStore.test.ts`
Expected: primeiro FAIL; depois PASS.

- [ ] **Step 3: A janela** (usar `design-system` e `frontend-design`; um estado por vez)

- **Sem provedor ou sem modelo:** "Conecte uma IA para ler o banco." + botão "Abrir Configurações de IA" (fecha esta e abre aquela).
- **Sem locais:** `EmptyState` "Nenhum mapa na biblioteca." + "Importar pasta de mapas".
- **Tudo lido:** "Os {n} locais do banco já foram lidos." + Fechar.
- **Confirmar:**
  - "Ler {n} locais ({m} imagens) com {Provedor} · {modelo}?";
  - texto: "As variações de um local (dia, noite, sangue…) são lidas uma vez só. A imagem vai reduzida para o provedor, e cada local gasta da sua conta nele.";
  - Cancelar / "Ler {n} locais" (primary).
- **Lendo:**
  - barra de progresso `feitos/total`;
  - "Lendo {atual}…";
  - botão "Parar", que vira "Parando depois deste local…" desativado;
  - "Fechar" fecha a janela sem parar a leitura.
- **Terminou** (depois de uma leitura, enquanto a janela está aberta):
  - "{x} locais lidos";
  - lista dos erros (`nome do local: mensagem`);
  - botões "Tentar de novo os que falharam" (só esses) e "Fechar".

`BarraStatus`: com `progresso` diferente de null, mostra "Lendo o banco {feitos}/{total}" como botão ghost que abre `abrirLerBanco()`.

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: sem erros, todos passando.

- [ ] **Step 4: Commit**

```bash
git add src/dialogs/LerBanco.tsx src/dialogs/LerBanco.module.css src/panels/BarraStatus.tsx src/store/bibliotecaStore.ts src/store/bibliotecaStore.test.ts src/App.tsx
git commit -m "feat(banco): janela Ler o banco com confirmação, progresso e parar"
```

(Inclua `src/components/ui/Estados.tsx` no `git add` se tiver mexido nele.)

---

## Fechamento

- [ ] Rodar tudo:

  Run: `npx tsc --noEmit && npm run lint && npm test && cd src-tauri && cargo test && cargo check`
  Expected: sem erros, todos os testes passando.
- [ ] Atualizar `docs/plano.md`:
  - marcar os itens da Etapa 7;
  - acrescentar as "Decisões deste plano" que valeram em Decisões;
  - atualizar "Onde paramos" para "falta o teste no app".
  
  Commit: `docs: fechar a Etapa 7 (falta o teste no app)`.
- [ ] Revisão final do ramo inteiro e, depois, abrir o app (`npm run tauri dev`) com a lista de teste para o usuário:
  1. Configurações de IA (Ctrl+,): guardar a chave, Testar, escolher o modelo e o provedor;
  2. importar `mapas/battlemaps` como Mapas e abrir Ler o banco: a contagem deve dar cerca de 52 locais. Mansão do Caos aparece com 2 andares e Acampamento de Verão - Casas com 3 casas. Cancelar sem ler;
  3. Ler o banco (Ctrl+Shift+L) de verdade com poucos locais: remover `battlemaps` da biblioteca, importar só 2 ou 3 pastas de local (por exemplo `Igreja 13x26` e `Cemitério`), ver o progresso e testar o Parar;
  4. fechar e reabrir o app: os locais lidos não aparecem para ler de novo ("Pronto quando");
  5. apagar a chave e conferir que ela sumiu do Gerenciador de Credenciais do Windows (Credenciais do Windows → "Croqui").
