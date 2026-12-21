# IA pelas assinaturas e leitura mais barata — Plano de implementação (Etapa 7B)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O Croqui lê o banco pela assinatura do Claude Pro ou do Google AI Pro, sem chave de API, mostrando a cota em %, avisando em 65% e 75%, pausando em 90% e gastando o mínimo de tokens.

**Architecture:** O Rust ganha uma ponte que roda os programas oficiais (`claude.exe`, `agy.exe`) com travas, no lugar do HTTP, quando a conexão do provedor é "assinatura". A interface continua mandando o mesmo `PedidoIa`, agora com `conexao`. As regras de cota, o guia de modelos e a pausa da fila são TS puro, com testes; as telas só mostram.

**Tech Stack:** Tauri 2, Rust (só `std::process`, nada novo), React 19, TypeScript strict, Zustand, zod 4, Vitest, cargo test.

**Spec:** `docs/superpowers/specs/2026-12-19-ia-pelas-assinaturas-design.md`

## Global Constraints

- **Nenhuma dependência nova**, nem no Cargo nem no npm.
- **Gasto:** ler o banco sempre passa pela confirmação. Quando a cota acaba, a fila para; **nunca** passa sozinha para a API nem para outro provedor.
- **Travas dos programas oficiais:**
  - Claude Code: `--tools ""`, `--safe-mode`, `--strict-mcp-config`, `--no-session-persistence`;
  - Antigravity: `--settings` por chamada com `useG1Credits: false`, `permissions.allow` só para a pasta de trabalho e `permissions.deny` para `command(*)`, `write_file(*)`, `read_url(*)`, `mcp(*)`, `read_file(C:/Users)` e a raiz de cada outro disco existente; pasta de trabalho em `C:\ProgramData\Croqui\leituras\<única>`, apagada depois;
  - nunca `--dangerously-skip-permissions`; o Croqui nunca altera as configurações dos dois programas.
- **Ambiente limpo:** o programa não recebe variáveis que comecem com `ANTHROPIC`, `CLAUDE`, `GEMINI`, `GOOGLE` ou `OPENAI`, menos `CLAUDE_CONFIG_DIR` (diz onde está o login).
- **Privacidade:** `claude auth status` devolve e-mail e organização; o Croqui nunca os guarda, mostra ou registra.
- **Chave de API:** as regras da Etapa 7 continuam (cofre do Windows; nunca em arquivo, log, mensagem, URL ou JS).
- **Imagem para a IA:** lado maior até 1.568 px, com pelo menos 24 px por quadrado e teto de 2.576 px.
- **Avisos:** 65% informa, 75% avisa (âmbar), 90% pausa (vermelho), 100% para.
- **Configurações e leituras antigas continuam abrindo.**
- **Texto e visual:** português; `src/theme/tokens.css` e `src/components/ui/`, sem valor solto. Usar as skills `frontend-design` e `design-system` nas Tarefas 8 e 9.
- **Git:** caminhos explícitos, nunca `git add -A`. Ramo `etapa-7b-assinaturas`, a partir do `main`.
- **Antes de fechar uma tarefa**, em paralelo: `npx tsc --noEmit`, `npm run lint`, `npm test` e `cargo test` (em `src-tauri/`).

## Review Focus

1. **Programa atualizado muda o texto da cota** ("Current session: 20% used"): o Croqui mostra "Cota indisponível" e a leitura continua; nunca trava nem mostra 0% falso. Testes nas Tarefas 2 e 7.
2. **Programa que não termina** (visto no teste do Gemini): o tempo limite encerra o processo e os filhos dele, a pasta temporária é apagada e a fila segue. Testes nas Tarefas 1 e 3.
3. **Login cobrado por uso** aparece no meio da fila, porque o usuário trocou de conta: a leitura para antes de gastar. Teste na Tarefa 2 (`apiKeySource` diferente de `none`).
4. **Janela Ler o banco fechada quando a leitura pausa em 90%:** a pergunta reaparece, e a leitura não fica parada em silêncio. Teste na Tarefa 7.
5. **Quem já usa o Gemini por chave** abre a versão nova e continua na chave, com o mesmo modelo. Teste na Tarefa 6.

---

## Decisões deste plano (o usuário pode mudar)

- **Só `.exe`:** instalação antiga do Claude Code pelo npm (`claude.cmd`) conta como "não encontrado", porque passar JSON por `.cmd` no Windows não é seguro.
- **Conexão de quem nunca escolheu:** se já havia modelo salvo para o provedor, continua na chave; senão, Claude e Gemini começam em Assinatura. O GPT é sempre chave.
- **Antigravity que não termina no tempo:** tenta mais uma vez; depois o local fica com erro.
- **Pausa em 90%:** depois de "Continuar mesmo assim", não pergunta de novo naquela leitura. Se a leitura já começa em 90% ou mais, a confirmação avisa e vale como resposta.
- **Três erros seguidos param a fila** (pendência da revisão da Etapa 7).

## Arquivos

| Arquivo | O que faz |
|---|---|
| `src-tauri/src/ia/programa.rs` (novo) | achar e rodar um programa com entrada, tempo limite e ambiente limpo |
| `src-tauri/src/ia/claude_code.rs` (novo) | argumentos, entrada e leitura das saídas do Claude Code |
| `src-tauri/src/ia/antigravity.rs` (novo) | o mesmo para o `agy`, mais a pasta de trabalho e as travas |
| `src-tauri/src/ia/gravadas/` | saídas reais: `claude_code_*`, `agy_*` |
| `src-tauri/src/ia/mod.rs`, `lib.rs` | `conexao` no pedido, `RespostaIa`, comandos `situacao_assinatura` e `cota_ia` |
| `src-tauri/src/ia/imagem.rs` | tamanho novo da imagem |
| `src-tauri/src/biblioteca.rs` | campos novos de `ConfigIa` |
| `src/ia/conexao.ts`, `src/ia/modelos.ts`, `src/ia/cota.ts` (novos) | regras puras: conexão e modelo em uso, guia de modelos, níveis e textos da cota |
| `src/store/cotaStore.ts` (novo) | cota de cada assinatura e avisos já dados |
| `src/store/bancoStore.ts` | pausa, erros seguidos, login conferido, gasto da leitura |
| `src/components/ui/Medidor.tsx` (novo) | barra de % com a hora em que renova |
| `src/dialogs/EscolhaModelo.tsx`, `SecaoAssinatura.tsx` (novos) | seletor de modelo com explicação; conexão por assinatura |

---

### Task 1: Rodar um programa com segurança

**Files:**
- Create: `src-tauri/src/ia/programa.rs`
- Modify: `src-tauri/src/ia/mod.rs` (`pub mod programa;`)

**Interfaces:**
- Produces:
  ```rust
  pub struct Chamada { pub exe: PathBuf, pub args: Vec<String>, pub entrada: Option<Vec<u8>>, pub pasta: PathBuf, pub tempo: Duration, pub ambiente: Vec<(String, String)> }
  pub struct Saida { pub codigo: Option<i32>, pub stdout: String, pub stderr: String }
  #[derive(Debug, PartialEq)] pub enum Falha { NaoAbriu, Tempo }
  pub fn rodar(chamada: Chamada) -> Result<Saida, Falha>          // bloqueante
  pub fn ambiente_limpo(vars: impl Iterator<Item = (OsString, OsString)>) -> Vec<(OsString, OsString)>
  pub fn achar(arquivo: &str, lugares: &[PathBuf], path: Option<&OsStr>) -> Option<PathBuf>
  ```

- [ ] **Step 1: Testes que falham**

```rust
fn cmd(args: &[&str], entrada: Option<Vec<u8>>, tempo: u64) -> Chamada { /* exe: C:\Windows\System32\cmd.exe, pasta: temp_dir() */ }

#[test] fn devolve_saida_e_codigo() {
    let s = rodar(cmd(&["/c", "echo oi& exit 3"], None, 10)).unwrap();
    assert_eq!((s.stdout.trim(), s.codigo), ("oi", Some(3)));
}
#[test] fn entrada_e_saida_grandes_nao_travam() {
    let linhas = "x".repeat(100) + "\r\n";
    let s = rodar(cmd(&["/c", "sort"], Some(linhas.repeat(20_000).into_bytes()), 30)).unwrap();
    assert_eq!(s.stdout.lines().count(), 20_000);
}
#[test] fn tempo_encerra_o_programa_e_os_filhos() {
    let inicio = Instant::now();
    assert_eq!(rodar(cmd(&["/c", "ping -n 30 127.0.0.1"], None, 1)).unwrap_err(), Falha::Tempo);
    assert!(inicio.elapsed() < Duration::from_secs(8));
}
#[test] fn programa_inexistente_da_nao_abriu() { /* exe: temp/nada.exe → Falha::NaoAbriu */ }
#[test] fn ambiente_tira_chaves_e_mantem_o_login() {
    let nomes = ["ANTHROPIC_API_KEY", "claude_code_x", "GEMINI_API_KEY", "GOOGLE_API_KEY", "OPENAI_API_KEY", "CLAUDE_CONFIG_DIR", "PATH"];
    let limpo = ambiente_limpo(nomes.iter().map(|n| (n.into(), "v".into())));
    assert_eq!(limpo.iter().map(|(n, _)| n.to_str().unwrap()).collect::<Vec<_>>(), ["CLAUDE_CONFIG_DIR", "PATH"]);
}
#[test] fn achar_prefere_os_lugares_conhecidos_e_depois_o_path() { /* tempdir com a/x.exe e b/x.exe; lugares=[a], path=b → a; sem a → b; x.cmd não conta */ }
```

- [ ] **Step 2:** `cargo test programa` → FAIL (módulo não existe).
- [ ] **Step 3: Implementar.** `Command` com `env_clear()` + `ambiente_limpo(vars_os())` + `ambiente`, `creation_flags(0x0800_0000)` (sem janela preta) e os três canais em pipe. Escrever a entrada, ler stdout e ler stderr em **três threads** (senão trava com imagem grande). Esperar com `try_wait` a cada 50 ms; no tempo limite, `taskkill /PID <pid> /T /F` e `wait()`.
- [ ] **Step 4:** `cargo test programa` → PASS.
- [ ] **Step 5: Commit** `feat(ia): rodar programas oficiais com tempo limite e ambiente limpo`

---

### Task 2: Claude Code

**Files:**
- Create: `src-tauri/src/ia/claude_code.rs`, `src-tauri/src/ia/gravadas/claude_code_leitura.jsonl`, `claude_code_sem_login.jsonl`, `claude_code_modelo.jsonl`, `claude_code_uso.json`
- Modify: `src-tauri/src/ia/mod.rs` (tipos abaixo)

**Interfaces:**
- Produces, em `mod.rs`:
  ```rust
  #[derive(Deserialize, Serialize, Clone, Copy, PartialEq, Debug)] #[serde(rename_all = "lowercase")]
  pub enum Conexao { Assinatura, Api }
  #[derive(Serialize, Clone, PartialEq, Debug)] #[serde(rename_all = "camelCase")]
  pub struct JanelaCota { pub janela: Janela /* "sessao" | "semana" */, pub usado: f64 /* 0 a 100 */, pub renova: Option<String> /* ISO, segundos desde 1970 ou o texto do Claude */ }
  #[derive(Serialize, Clone, PartialEq, Debug)] #[serde(rename_all = "camelCase")]
  pub struct RespostaIa { pub texto: String, pub cota: Option<Vec<JanelaCota>> }
  #[derive(Serialize, Clone, Copy, PartialEq, Debug)] #[serde(rename_all = "camelCase")]
  pub enum Situacao { Pronto, SemLogin, NaoEncontrado, LoginApi, Desconhecido }
  ```
- Produces, em `claude_code.rs`:
  ```rust
  pub fn argumentos(pedido: &PedidoIa) -> Vec<String>
  pub fn entrada(pedido: &PedidoIa, imagem_b64: Option<&str>) -> Vec<u8>
  pub const AMBIENTE: [(&str, &str); 1] = [("DISABLE_PROMPT_CACHING", "1")];
  pub fn ler(stdout: &str) -> Result<RespostaIa, ErroIa>
  pub fn ler_situacao(stdout: &str) -> Situacao
  pub fn ler_cota(stdout: &str) -> Option<Vec<JanelaCota>>
  ```

- [ ] **Step 1: Gravar as saídas reais** (vistas em 2026-12-21, sem dados pessoais):

`claude_code_leitura.jsonl`:
```json
{"type":"system","subtype":"init","tools":["StructuredOutput"],"mcp_servers":[],"model":"claude-opus-5-5","apiKeySource":"none"}
{"type":"rate_limit_event","rate_limit_info":{"status":"allowed","resetsAt":1797868200,"rateLimitType":"five_hour","unifiedWindows":{"five_hour":{"utilization":0.14,"resetsAt":1797868200,"status":"allowed"},"seven_day":{"utilization":0.3,"resetsAt":1797940800,"status":"allowed"}}}}
{"type":"result","subtype":"success","is_error":false,"num_turns":2,"structured_output":{"descricao":"Uma igreja.","etiquetas":["igreja"],"comodos":[],"ocupacao":["...."],"passagens":["sul"]},"total_cost_usd":0.05}
```
`claude_code_sem_login.jsonl`:
```json
{"type":"system","subtype":"init","apiKeySource":"none"}
{"type":"assistant","error":"authentication_failed","message":{"content":[{"type":"text","text":"Not logged in · Please run /login"}]}}
{"type":"result","subtype":"success","is_error":true,"api_error_status":null,"result":"Not logged in · Please run /login"}
```
`claude_code_modelo.jsonl` (a segunda linha não é JSON, e isso é de propósito):
```
{"type":"system","subtype":"init","apiKeySource":"none"}
[claude-code:unrecognized_model] {"model":"claude-nao-existe","query_source":"sdk"}
{"type":"assistant","error":"model_not_found","message":{"content":[]}}
{"type":"result","subtype":"success","is_error":true,"api_error_status":404,"result":"There's an issue with the selected model (claude-nao-existe)."}
```
`claude_code_uso.json`:
```json
{"num_turns":0,"is_error":false,"result":"You are currently using your subscription to power your Claude Code usage\n\nCurrent session: 20% used · resets Dec 21, 12:50pm (America/Fortaleza)\nCurrent week (all models): 31% used · resets Dec 22, 9am (America/Fortaleza)\n"}
```

- [ ] **Step 2: Testes que falham**

```rust
#[test] fn argumentos_desligam_tudo() {
    let a = argumentos(&pedido("opus"));
    let depois = |nome: &str| a[a.iter().position(|x| x == nome).unwrap() + 1].as_str();
    assert_eq!((depois("--tools"), depois("--model"), depois("--input-format"), depois("--output-format")), ("", "opus", "stream-json", "stream-json"));
    for flag in ["-p", "--safe-mode", "--strict-mcp-config", "--no-session-persistence", "--verbose"] { assert!(a.iter().any(|x| x == flag), "{flag}"); }
    assert_eq!(depois("--system-prompt"), "INSTRUCOES");
    assert_eq!(serde_json::from_str::<Value>(depois("--json-schema")).unwrap(), pedido("opus").esquema);
}
#[test] fn entrada_tem_imagem_antes_do_texto_numa_linha_so() { /* uma linha; content[0].type=image, source.data=b64, media_type=image/jpeg; content[1].text=pedido.texto; sem imagem → só texto */ }
#[test] fn le_a_resposta_e_a_cota() {
    let r = ler(LEITURA).unwrap();
    assert_eq!(serde_json::from_str::<Value>(&r.texto).unwrap()["descricao"], "Uma igreja.");
    assert_eq!(r.cota.unwrap(), vec![
        JanelaCota { janela: Janela::Sessao, usado: 14.0, renova: Some("1797868200".into()) },
        JanelaCota { janela: Janela::Semana, usado: 30.0, renova: Some("1797940800".into()) }]);
}
#[test] fn sem_login_e_erro_de_chave() { /* tipo Chave, "O Claude Code está sem login. Abra um terminal, rode claude e entre com a sua conta." */ }
#[test] fn modelo_inexistente_ignora_linha_que_nao_e_json() { /* tipo Resposta, "O Claude não conhece o modelo escolhido. Troque em Configurações de IA." */ }
#[test] fn login_por_chave_para_antes_de_ler() {
    let e = ler(&LEITURA.replace(r#""apiKeySource":"none""#, r#""apiKeySource":"ANTHROPIC_API_KEY""#)).unwrap_err();
    assert_eq!((e.tipo, e.mensagem.as_str()), (TipoErroIa::Chave, "O Claude Code está usando uma chave de API, que é cobrada à parte. Entre com o seu plano: rode claude e use /login."));
}
#[test] fn cota_acabou_e_erro_de_limite() { /* três entradas: assistant.error "rate_limit"; rate_limit_info.status "rejected"; result is_error com "You've hit your session limit" → tipo Limite, "A cota do Claude acabou. Os locais já lidos estão salvos; continue quando ela renovar." */ }
#[test] fn saida_vazia_ou_sem_result_e_erro_de_resposta() {}
#[test] fn situacao_do_login() {
    let s = |j: &str| ler_situacao(j);
    assert_eq!(s(r#"{"loggedIn":true,"authMethod":"claude.ai","subscriptionType":"pro","email":"x"}"#), Situacao::Pronto);
    assert_eq!(s(r#"{"loggedIn":false,"authMethod":"none"}"#), Situacao::SemLogin);
    assert_eq!(s(r#"{"loggedIn":true,"authMethod":"api_key","apiKeySource":"ANTHROPIC_API_KEY"}"#), Situacao::LoginApi);
    assert_eq!(s(r#"{"loggedIn":true,"authMethod":"claude.ai"}"#), Situacao::Desconhecido);
    assert_eq!(s("texto novo"), Situacao::Desconhecido);
}
#[test] fn cota_pelo_comando_usage() {
    assert_eq!(ler_cota(USO).unwrap()[0], JanelaCota { janela: Janela::Sessao, usado: 20.0, renova: Some("Dec 21, 12:50pm".into()) });
    assert_eq!(ler_cota(USO).unwrap()[1].usado, 31.0);
    assert_eq!(ler_cota(r#"{"result":"Outro texto"}"#), None);
}
```

- [ ] **Step 3:** `cargo test claude_code` → FAIL.
- [ ] **Step 4: Implementar.** Ler linha a linha e ignorar o que não for JSON. Ordem dos erros: `apiKeySource` diferente de `none`, depois limite, login, modelo, `is_error` (mensagem por `limpar_mensagem`), falta de `structured_output`. `texto` é o `structured_output` serializado.
- [ ] **Step 5:** `cargo test claude_code` → PASS.
- [ ] **Step 6: Commit** `feat(ia): adaptador do Claude Code pela assinatura`

---

### Task 3: Antigravity

**Files:**
- Create: `src-tauri/src/ia/antigravity.rs`, `src-tauri/src/ia/gravadas/agy_leitura.jsonl`, `agy_tempo.txt`, `agy_uso.json`

**Interfaces:**
- Consumes: `RespostaIa`, `JanelaCota`, `Situacao` (Tarefa 2).
- Produces:
  ```rust
  pub struct PastaDeTrabalho(PathBuf);                       // Drop apaga a pasta
  impl PastaDeTrabalho { pub fn criar(base: &Path, jpeg: Option<&[u8]>, esquema: &Value) -> Result<Self, ErroIa>; pub fn caminho(&self) -> &Path }
  pub fn base_de_trabalho() -> PathBuf                        // %ProgramData%\Croqui\leituras
  pub fn outros_discos() -> Vec<String>                       // ["L:/"]: raízes existentes, menos C:
  pub fn configuracoes(pasta: &Path, discos: &[String]) -> Value
  pub fn argumentos(pedido: &PedidoIa, pasta: &Path, discos: &[String], tempo: Duration) -> Vec<String>
  pub fn ler(saida: &Saida) -> Result<RespostaIa, ErroIa>     // cota: None
  pub fn ler_situacao(saida: &Saida) -> Situacao
  pub fn ler_cota(stdout: &str, modelo: &str) -> Option<Vec<JanelaCota>>
  ```

- [ ] **Step 1: Gravar as saídas reais**

`agy_leitura.jsonl`:
```json
{"event":"init","conversation_id":"b9483a61","init":{"model":"gemini-helium-low"}}
{"event":"result","result":{"status":"SUCCESS","response":"{}","structured_output":{"descricao":"Uma igreja.","etiquetas":[],"comodos":[],"ocupacao":["...."],"passagens":[]},"usage":{"input_tokens":27683,"output_tokens":3095}}}
```
`agy_tempo.txt` (stderr, saída 3):
```
[agy] print timeout after 2m30s with turn in progress; returning partial output
AGY_ERROR: {"short_error":"print timeout after 2m30s with the turn still in progress; the response is partial","status":"DEADLINE_EXCEEDED","retryable":false,"reason":"print_timeout"}
```
`agy_uso.json`:
```json
{"status":"SUCCESS","command":{"name":"usage","data":{"groups":[{"name":"Gemini Models","buckets":[{"id":"gemini-weekly","window":"weekly","remaining_fraction":0.99,"reset_time":"2026-12-28T11:15:37Z"},{"id":"gemini-5h","window":"5h","remaining_fraction":0.95,"reset_time":"2026-12-21T16:15:37Z"}]},{"name":"Claude and GPT models","buckets":[{"id":"3p-weekly","window":"weekly","remaining_fraction":1},{"id":"3p-5h","window":"5h","remaining_fraction":1}]}]}}}
```

- [ ] **Step 2: Testes que falham**

```rust
#[test] fn configuracoes_negam_tudo_menos_a_pasta() {
    let c = configuracoes(Path::new("C:/ProgramData/Croqui/leituras/a1"), &["L:/".into()]);
    assert_eq!(c, json!({ "useG1Credits": false, "permissions": {
        "allow": ["read_file(C:/ProgramData/Croqui/leituras/a1)"],
        "deny": ["command(*)", "write_file(*)", "read_url(*)", "mcp(*)", "read_file(C:/Users)", "read_file(L:/)"] } }));
}
#[test] fn argumentos_do_agy() { /* --model, --output-format stream-json, --json-schema <pasta>/esquema.json, --settings, --sandbox, --disable-slash-commands, --print-timeout = tempo − 10 s, -p por último = instrucoes + "\n\nAbra a imagem mapa.jpg desta pasta. " + texto; sem imagem, sem essa frase; nenhum contém "dangerously" */ }
#[test] fn pasta_tem_so_a_imagem_e_o_esquema_e_some_no_fim() {}
#[test] fn le_a_resposta() {}
#[test] fn tempo_esgotado_e_erro_de_rede() { /* tipo Rede, "O Gemini demorou demais para responder. Tente de novo ou escolha um modelo mais leve." */ }
#[test] fn cota_esgotada_e_erro_de_limite() { /* AGY_ERROR com status RESOURCE_EXHAUSTED → Limite, "A cota do Gemini acabou. Os locais já lidos estão salvos; continue quando ela renovar." */ }
#[test] fn sem_login() { /* stderr "authentication required" → Chave, "O Antigravity está sem login. Abra um terminal, rode agy e entre com a sua conta Google." */ }
#[test] fn situacao() { /* "Signed in (Google OAuth)." código 0 → Pronto; código 1 → SemLogin; código 0 com "API key" → LoginApi; código 0 com outro texto → Desconhecido */ }
#[test] fn cota_do_grupo_do_modelo() {
    let c = ler_cota(USO, "gemini-helium-low").unwrap();
    assert_eq!((c[0].janela, c[0].usado.round(), c[0].renova.as_deref()), (Janela::Sessao, 5.0, Some("2026-12-21T16:15:37Z")));
    assert_eq!(ler_cota(USO, "claude-sonnet-5-5-medium").unwrap()[0].usado, 0.0);
    assert_eq!(ler_cota("{}", "gemini-helium-low"), None);
}
```

- [ ] **Step 3:** `cargo test antigravity` → FAIL.
- [ ] **Step 4: Implementar.** Caminhos sempre com `/`. Pasta única: milissegundos + contador. Grupo da cota: baldes `3p-*` se o modelo começa com `claude` ou `gpt`; senão `gemini-*`. A sessão vem sempre antes da semana.
- [ ] **Step 5:** `cargo test antigravity` → PASS.
- [ ] **Step 6: Commit** `feat(ia): adaptador do Antigravity com travas por chamada`

---

### Task 4: Imagem de 1.568 px

**Files:**
- Modify: `src-tauri/src/ia/imagem.rs` (`tamanho_reduzido`, `preparar_para_ia` e os testes de limite)

**Interfaces:**
- Produces: `pub fn tamanho_reduzido(largura: u32, altura: u32, colunas: u32, linhas: u32) -> (u32, u32)`

- [ ] **Step 1: Testes que falham** (os antigos `confere_limite` passam a usar a assinatura nova, com o limite de 1.568)

```rust
#[test] fn mapa_comum_vai_ate_1568() {
    let (l, a) = tamanho_reduzido(2993, 6000, 13, 26);
    assert_eq!(a + MARGEM, 1568);
    assert!((l as f64 / a as f64 - 2993.0 / 6000.0).abs() < 0.01);
}
#[test] fn grade_grande_cresce_ate_24_px_por_quadrado() {
    let (l, a) = tamanho_reduzido(11200, 8400, 80, 60);
    assert!(l / 80 >= 24 && a / 60 >= 24, "{l}x{a}");
    assert!(l + MARGEM <= 2576);
}
#[test] fn grade_enorme_respeita_o_teto() { /* 20000x20000, 200x200 → lado + MARGEM <= 2576 e blocos <= 4784 */ }
#[test] fn imagem_pequena_nao_cresce() { assert_eq!(tamanho_reduzido(800, 600, 40, 30), (800, 600)); }
```

- [ ] **Step 2:** `cargo test imagem` → FAIL. **Step 3:** implementar: a meta é o maior entre 1.568 e o lado que dá 24 px por quadrado, limitado pelos tetos atuais. **Step 4:** `cargo test imagem` → PASS.
- [ ] **Step 5: Commit** `perf(ia): imagem de até 1568 px, com 24 px por quadrado`

---

### Task 5: Ligar a ponte no `pedir_ia` e guardar a conexão

**Files:**
- Modify: `src-tauri/src/ia/mod.rs`, `src-tauri/src/lib.rs`, `src-tauri/src/biblioteca.rs` (`ConfigIa`), `src/platform/ia.ts`, `src/platform/biblioteca.ts`, `src/gerador/leitura.ts`
- Test: os mesmos, e `src/gerador/leitura.test.ts`

**Interfaces:**
- Consumes: Tarefas 1 a 4.
- Produces, no Rust: `PedidoIa.conexao: Conexao` (sem o campo, `Api`); `pedir_ia -> Result<RespostaIa, ErroIa>`; `#[tauri::command] situacao_assinatura(provedor) -> Situacao`; `#[tauri::command] cota_ia(provedor, modelo: String) -> Option<Vec<JanelaCota>>`; `ConfigIa` com `conexoes` e `modelos_assinatura` (`BTreeMap<String, String>`, `default`, fora do JSON quando vazios).
- Produces, no TS:
  ```ts
  export type Conexao = 'assinatura' | 'api';
  export type Situacao = 'pronto' | 'semLogin' | 'naoEncontrado' | 'loginApi' | 'desconhecido';
  export type JanelaCota = { janela: 'sessao' | 'semana'; usado: number; renova: string | null };
  export type RespostaIa = { texto: string; cota: JanelaCota[] | null };
  export function pedirIa(pedido: PedidoIa): Promise<RespostaIa>;
  export function situacaoAssinatura(provedor: Provedor): Promise<Situacao>;
  export function cotaIa(provedor: Provedor, modelo: string): Promise<JanelaCota[] | null>;
  // ConfigIa: + conexoes?: Partial<Record<Provedor, Conexao>>; modelosAssinatura?: Partial<Record<Provedor, string>>
  // montarPedidoLeitura(local, provedor, modelo, conexao); esquemaLeitura: + conexao: z.enum(['assinatura','api']).optional()
  // MODELO_PADRAO.claude passa a 'claude-haiku-5-5' (só para a API)
  ```

- [ ] **Step 1: Testes que falham**
  - Rust `biblioteca`: configuração gravada pela Etapa 7 (`"ia":{"provedor":"gemini","modelos":{"gemini":"gemini-3.8-flash"}}`) abre com os mapas novos vazios, e gravar de novo não acrescenta campos.
  - Rust `mod`: pedido sem `conexao` vira `Api`; `openai` com `Assinatura` dá erro `Outro` "O GPT ainda não funciona pela assinatura."; `Situacao::SemLogin` serializa como `"semLogin"`; `repetir_se_tempo(f)` chama `f` de novo **uma** vez só com `Falha::Tempo` ou erro `Rede`, e nunca com `Limite`.
  - TS `leitura.test.ts`: uma leitura antiga, sem `conexao`, continua válida; `montarPedidoLeitura(..., 'assinatura').conexao === 'assinatura'`; `lerRespostaLeitura` guarda a conexão recebida em `extras`.
- [ ] **Step 2:** `cargo test` e `npx vitest run src/gerador` em paralelo → FAIL.
- [ ] **Step 3: Implementar.** `pedir_ia` se divide depois de preparar a imagem: API como hoje (com `cota: None`), assinatura pela ponte, em `spawn_blocking`. Lugares dos programas: `%USERPROFILE%\.local\bin\claude.exe` e `%LOCALAPPDATA%\agy\bin\agy.exe`, depois o PATH. Tempo: 180 s por chamada, ou 480 s se o modelo termina em `-xhigh` (levou 392 s no teste) e, nesse caso, sem segunda tentativa. No `agy`, `--print-timeout` é o tempo menos 10 s. Situação: `claude auth status`, `agy login --status`. Cota: `claude -p /usage --output-format json --safe-mode --no-session-persistence`, `agy usage --json`, com limite de 20 s. O tratamento de `Falha::NaoAbriu` é erro `Chave` com "O Claude Code não foi encontrado neste computador." (ou "O Antigravity…").
- [ ] **Step 4:** as quatro verificações em paralelo → PASS (o `bancoStore` passa a usar `resposta.texto`; ajustar o mock dos testes para `{ texto: RESPOSTA, cota: null }`).
- [ ] **Step 5: Commit** `feat(ia): ler o banco pela assinatura`

---

### Task 6: Regras puras: conexão, guia de modelos e cota

**Files:**
- Create: `src/ia/conexao.ts`, `src/ia/modelos.ts`, `src/ia/cota.ts` e os três `.test.ts`
- Modify: `src/store/bibliotecaStore.ts` (`modeloDe` usa `modeloEmUso`)

**Interfaces:**
- Produces:
  ```ts
  // conexao.ts
  export const TEM_ASSINATURA: readonly Provedor[]; // ['claude', 'gemini']
  export function conexaoDe(ia: ConfigIa, provedor: Provedor): Conexao;
  export function modeloEmUso(ia: ConfigIa, provedor: Provedor): string | null;
  export function comModelo(ia: ConfigIa, provedor: Provedor, modelo: string): ConfigIa; // grava no mapa da conexão atual
  // modelos.ts
  export type InfoModelo = { id: string; nome: string; paraQue: string; vantagem: string; desvantagem: string; tempo: string; gasto: 'baixo' | 'médio' | 'alto' };
  export const MODELOS_ASSINATURA: Record<'claude' | 'gemini', readonly InfoModelo[]>; // o primeiro é o padrão
  export function infoModelo(provedor: Provedor, id: string): InfoModelo | null;
  // cota.ts
  export type NivelCota = 'normal' | 'informa' | 'aviso' | 'critico' | 'esgotada';
  export function nivelDe(usado: number): NivelCota;
  export function piorJanela(cota: JanelaCota[]): JanelaCota | null;
  export function quandoRenova(renova: string | null, agora: Date): string | null;
  export function textoDoAviso(nome: string, janela: JanelaCota, agora: Date): string;
  export function gastoDaSessao(antes: JanelaCota[] | null, depois: JanelaCota[] | null): number | null;
  ```

- [ ] **Step 1: Testes que falham**

```ts
// conexao
expect(conexaoDe({ provedor: 'gemini', modelos: { gemini: 'gemini-3.8-flash' } }, 'gemini')).toBe('api'); // quem já usava a chave
expect(conexaoDe({ provedor: null, modelos: {} }, 'claude')).toBe('assinatura');
expect(conexaoDe({ provedor: null, modelos: {}, conexoes: { openai: 'assinatura' } }, 'openai')).toBe('api');
expect(modeloEmUso({ provedor: 'claude', modelos: {} }, 'claude')).toBe('opus');
expect(modeloEmUso({ provedor: 'claude', modelos: {}, conexoes: { claude: 'api' } }, 'claude')).toBe('claude-haiku-5-5');
expect(comModelo({ provedor: 'claude', modelos: {} }, 'claude', 'haiku').modelosAssinatura).toEqual({ claude: 'haiku' });
// modelos: ids únicos; o primeiro do Claude é 'opus' e o do Gemini é 'gemini-helium-low'; nenhum texto vazio
// cota
expect([64.9, 65, 75, 90, 100].map(nivelDe)).toEqual(['normal', 'informa', 'aviso', 'critico', 'esgotada']);
const agora = new Date(2026, 11, 21, 9, 0);
expect(quandoRenova('Dec 21, 12:50pm', agora)).toBe('12:50');
expect(quandoRenova('Dec 22, 9am', agora)).toBe('ter 9:00');
expect(quandoRenova('Jan 2, 12am', agora)).toBe('sáb 2/1 0:00');     // vira o ano; a mais de 6 dias mostra a data
expect(quandoRenova(String(new Date(2026, 11, 21, 12, 50).getTime() / 1000), agora)).toBe('12:50');
expect(quandoRenova(new Date(2026, 11, 21, 13, 15).toISOString(), agora)).toBe('13:15');
expect(quandoRenova('amanhã', agora)).toBeNull();
expect(textoDoAviso('Claude', { janela: 'sessao', usado: 65.4, renova: 'Dec 21, 12:50pm' }, agora)).toBe('Você já usou 65% da sessão do Claude. Renova às 12:50.');
expect(textoDoAviso('Gemini', { janela: 'semana', usado: 76, renova: null }, agora)).toBe('Você já usou 76% da semana do Gemini.');
// gastoDaSessao: 14 → 20 dá 6; 95 → 3 (renovou no meio) dá null; sem cota dá null
```

- [ ] **Step 2:** `npx vitest run src/ia` → FAIL.
- [ ] **Step 3: Implementar.** Os textos do guia são os da tabela "Trocar de modelo, sabendo o que muda" da proposta. Ids: `opus`, `sonnet`, `haiku`; `gemini-helium-low`, `gemini-4-carbon-low`, `gemini-4-neon-medium`, `gemini-4-neon-xhigh`, `claude-sonnet-5-5-medium`.
- [ ] **Step 4:** `npx vitest run src/ia src/store` → PASS.
- [ ] **Step 5: Commit** `feat(ia): conexão por provedor, guia de modelos e regras da cota`

---

### Task 7: Cota no store, pausa e avisos

**Files:**
- Create: `src/store/cotaStore.ts`, `src/store/cotaStore.test.ts`
- Modify: `src/store/bancoStore.ts`, `bancoStore.test.ts`, `src/store/avisoStore.ts` (tipos `'info'` e `'aviso'`), `src/components/ui/Toast.tsx` (ícones `Info` e `TriangleAlert`; os dois somem sozinhos), `src/App.tsx`

**Interfaces:**
- Consumes: `cotaIa`, `situacaoAssinatura` (Tarefa 5); regras da Tarefa 6.
- Produces:
  ```ts
  type EstadoCota = { janelas: JanelaCota[] | null; atualizadaEm: number | null; buscando: boolean };
  useCotaStore: { cotas: Partial<Record<Provedor, EstadoCota>>; atualizar(p: Provedor): Promise<JanelaCota[] | null>; receber(p: Provedor, janelas: JanelaCota[]): void }
  // bancoStore
  ProgressoLeitura: + pausa: string | null; + inicioDoAtual: number | null
  lerLocais(locais: Local[], opcoes?: { aceitaLoginDesconhecido?: boolean }): Promise<void>
  continuar(): void
  ultimoGasto: number | null // % da sessão usada pela última leitura
  ```

- [ ] **Step 1: Testes que falham**
  - `cotaStore`:
    - `receber` com 65 dá um aviso `info`; receber 66 depois não repete;
    - 60 → 80 dá só o aviso de 75%, do tipo `aviso`;
    - a janela renova (80 → 5) e volta a 65: avisa de novo;
    - sessão e semana avisam separadas;
    - `atualizar` com `null` deixa `janelas: null` e não avisa; com rejeição, também;
    - duas chamadas juntas de `atualizar` fazem uma consulta só;
    - trocar o modelo do Gemini para `claude-sonnet-5-5-medium` consulta a outra cota e muda o nome no aviso.
  - `bancoStore`:
    - em 91% depois do 1º local, `progresso.pausa` tem o texto do aviso, o 2º local não é pedido e a janela `lerBanco` abre se nenhuma outra estiver aberta; `continuar()` retoma e não pausa de novo em 93%;
    - `parar()` durante a pausa termina com o 1º local salvo;
    - começando em 92%, não pausa;
    - 100% para a fila sem perguntar;
    - conexão `api` nunca consulta cota nem pausa;
    - situação `loginApi`, `semLogin` ou `naoEncontrado`: nenhum pedido, e um aviso de erro; `desconhecido` só lê com `aceitaLoginDesconhecido`;
    - três erros seguidos param a fila; erro, acerto, erro, erro não param;
    - `ultimoGasto` = sessão no fim menos no começo;
    - a leitura salva leva `conexao: 'assinatura'`.
- [ ] **Step 2:** `npx vitest run src/store` → FAIL.
- [ ] **Step 3: Implementar.** Depois de cada local: `resposta.cota` se veio (Claude), senão `atualizar(provedor)` (Gemini). No Antigravity a cota depende do modelo: trocar entre um Gemini e o Claude Sonnet zera os avisos já dados e consulta de novo, e o nome no aviso passa a ser "Claude pelo Antigravity". `App.tsx` chama `atualizar` do provedor em uso ao abrir, só se a conexão for assinatura.
- [ ] **Step 4:** as verificações de TS em paralelo → PASS.
- [ ] **Step 5: Commit** `feat(banco): avisos de cota e pausa em 90%`

---

### Task 8: Configurações de IA

**Files:**
- Create: `src/components/ui/Medidor.tsx`, `src/dialogs/EscolhaModelo.tsx`, `src/dialogs/SecaoAssinatura.tsx` e os `.module.css`
- Modify: `src/dialogs/ConfiguracoesIa.tsx`, `ConfiguracoesIa.module.css`, `src/theme/tokens.css` (`--cor-aviso`, `--cor-critico`)

**Interfaces:**
- Produces: `<Medidor rotulo valor nivel detalhe />`; `<EscolhaModelo provedor />` (lê e grava com `modeloEmUso`/`comModelo`); `<SecaoAssinatura provedor />`.

- [ ] **Step 1:** carregar `frontend-design` e `design-system`.
- [ ] **Step 2: Montar.**
  - Claude e Gemini: "Conectar por" Assinatura ou Chave de API. A seção da chave atual continua igual para a API.
  - Assinatura, por situação:
    - `pronto`: "Conectado pelo seu plano", medidores de sessão e semana ("20% · renova 12:50"), Testar e o modelo;
    - `semLogin`: "Sem login. Abra um terminal, rode `claude` e entre com a sua conta." (Gemini: `agy`), com Conferir de novo;
    - `naoEncontrado`: "Não encontrado neste computador." e o comando de instalação oficial (`irm https://claude.ai/install.ps1 | iex` ou `irm https://antigravity.google/cli/install.ps1 | iex`), com Copiar e Conferir de novo;
    - `loginApi`: "Logado com chave de API, que é cobrada à parte. Entre com o seu plano para usar aqui.";
    - `desconhecido`: "Não deu para confirmar que o login é do seu plano. O Croqui vai perguntar antes de ler."
  - Testar: situação e cota, sem gastar tokens. Cota nula: "Cota indisponível".
  - `EscolhaModelo`: o seletor e, embaixo, a ficha do modelo escolhido (para que serve, vantagem, desvantagem, tempo, gasto). "Comparar modelos" abre a tabela com todos, e clicar numa linha escolhe.
  - "Ler o banco com": provedores com chave **ou** com assinatura `pronto`/`desconhecido`.
  - Notas do rodapé: a assinatura usa a cota do plano, a mesma do Claude Code e do claude.ai; o Antigravity guarda as conversas neste computador; na chave gratuita do Gemini, o Google pode usar o que for enviado para melhorar os produtos dele.
- [ ] **Step 3:** conferir o comando de instalação do Claude Code em `code.claude.com/docs` antes de fixar o texto.
- [ ] **Step 4:** verificações de TS em paralelo; `npm run tauri dev` e conferir as duas seções na tela, com os dois programas reais.
- [ ] **Step 5: Commit** `feat(ia): assinaturas, cota e guia de modelos nas Configurações de IA`

---

### Task 9: Ler o banco e barra de status

**Files:**
- Modify: `src/dialogs/LerBanco.tsx`, `LerBanco.module.css`, `src/panels/BarraStatus.tsx`, `BarraStatus.module.css`

**Interfaces:**
- Consumes: Tarefas 6 a 8.

- [ ] **Step 1: Montar.**
  - **Confirmação:**
    - "Ler [n] de 52 locais agora": `NumberInput` de 1 ao total, começando no total;
    - `EscolhaModelo`, para trocar ali mesmo;
    - pela assinatura: "Usa a cota da sua assinatura, sem custo extra. Se ela acabar no meio, os locais lidos ficam salvos e você continua depois.", com os medidores; em 90% ou mais: "A sessão do Claude já está em 92%. A leitura pode parar no meio.";
    - pela API, o texto atual ("gasta da sua conta");
    - login `desconhecido`: "Não deu para confirmar que o login é do seu plano. Se for uma conta de API, a leitura é cobrada." e o botão "Ler mesmo assim".
  - **Lendo:** "Lendo Igreja… 23 s" (conta desde `inicioDoAtual`) e o medidor da sessão.
  - **Pausa:** o texto do aviso, "Continuar mesmo assim" e "Parar por aqui".
  - **Fim:** "12 locais lidos. Usou 8% da sessão do Claude." (sem `ultimoGasto`, só a primeira frase).
  - **Barra de status:** "Claude 20%" com a pior janela, na cor do nível, abrindo as Configurações de IA; some na conexão por API. Pausada: "Leitura pausada" no lugar de "Lendo o banco".
- [ ] **Step 2:** verificações de TS em paralelo → PASS.
- [ ] **Step 3: Commit** `feat(banco): escolher modelo e quantidade, cota na leitura e na barra`

---

### Task 10: Leitura real e fechamento

**Files:**
- Modify: `docs/plano.md`, `CLAUDE.md` (conexão por assinatura na Stack e na regra de chaves)

- [ ] **Step 1:** com o app aberto, ler **um** local pelo Claude (Opus) e **um** pelo Gemini (Helium). Conferir: a leitura salva com `conexao`, a cota mudou na tela, `C:\ProgramData\Croqui\leituras` ficou vazia e nenhum `agy.exe` ou `claude.exe` da leitura sobrou rodando. Gastar só essas duas.
- [ ] **Step 2:** forçar os avisos em desenvolvimento chamando `useCotaStore.getState().receber` com 65, 76 e 91, sem gastar cota.
- [ ] **Step 3:** todas as verificações, mais `cargo clippy`, em paralelo → sem erros.
- [ ] **Step 4:** revisão final do ramo por um revisor novo; corrigir o que for crítico ou importante, cada correção com um teste que falhava antes.
- [ ] **Step 5:** atualizar "Onde paramos" e o roteiro (Etapa 7B), fazer o commit `docs: fechar a Etapa 7B` e entregar ao usuário a lista numerada de testes. Juntar no `main` só com o OK dele.
