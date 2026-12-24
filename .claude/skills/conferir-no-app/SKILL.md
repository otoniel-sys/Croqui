---
name: conferir-no-app
description: Use para abrir o Croqui em desenvolvimento e conferir uma tela ou fluxo na própria janela (foto, rodar código na página, clicar), antes de pedir o teste ao usuário ou para investigar um erro que só aparece no app. Guarda e devolve as configurações do usuário.
---

# Conferir no app

Os testes automáticos cobrem a lógica, mas uma tela nova só fica conferida no app de verdade. Esta skill abre o Croqui com a depuração remota do WebView2 e fala com a janela pelos scripts desta pasta. Ela nunca mexe nas pastas de mapas, tokens e props do usuário.

## 1. Guardar as configurações do usuário

Conferir pela tela pode gravar leituras, pastas e modelos em `%APPDATA%/com.croqui.app/`. Antes de abrir o app, guarde uma cópia numa pasta do scratchpad:

```bash
node .claude/skills/conferir-no-app/config.mjs guardar "<scratchpad>/copia-config"
```

Se a pasta já tem uma cópia, o script recusa: use uma pasta nova. Nunca use `--forcar` só para passar, porque a cópia velha pode ser a única boa.

## 2. Abrir o app

1. Confira se já há um app aberto: `Get-NetTCPConnection -LocalPort 1420 -State Listen` (PowerShell). Se houver, ele pode ser do usuário. Pergunte antes de fechar.
2. Abra em segundo plano (Bash, `run_in_background`), com a porta de depuração:
   ```bash
   WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--remote-debugging-port=9222" npm run tauri dev > "<scratchpad>/tauri-dev.log" 2>&1
   ```
3. Espere o processo `croqui.exe` aparecer (`Get-Process croqui`). A primeira compilação do Rust leva alguns minutos.
4. Espere a interface montar: `document.readyState` fica `complete` antes do React desenhar a tela. Espere até haver botões (`document.querySelectorAll('button').length > 3`).

Enquanto a porta 9222 está aberta, qualquer programa do PC pode controlar a janela, inclusive comandos que gastam a cota da IA. Feche o app quando terminar, ou reabra sem a porta antes de entregar ao usuário.

## 3. Conferir

```bash
node .claude/skills/conferir-no-app/cdp.mjs foto "<scratchpad>/tela.png"    # depois leia a foto com Read
node .claude/skills/conferir-no-app/cdp.mjs eval "document.title"
node .claude/skills/conferir-no-app/cdp.mjs eval "<scratchpad>/passo.js"   # código mais longo num arquivo
```

- Código com `await` vai dentro de `(async () => { ... })()`.
- Os atalhos do app respondem a `KeyboardEvent` disparados em `window`, como `new KeyboardEvent('keydown', { key: 'g', ctrlKey: true })`.
- Clicar: ache o botão pelo texto (`[...document.querySelectorAll('button')].find(b => b.textContent.includes('Gerar'))`) e chame `.click()`.
- **Não gere mapas nem leia o banco pela IA sem o OK do usuário**: isso gasta a cota ou a conta dele.

## 4. Fechar e devolver

1. Pare a tarefa em segundo plano que você abriu (TaskStop). Se `target\debug\croqui.exe` continuar aberto, pare **só ele** (`Stop-Process -Name croqui`). Nunca pare outros `node.exe`, que podem ser de outros programas do usuário.
2. Com o app fechado (aberto, ele grava por cima), devolva e confira:
   ```bash
   node .claude/skills/conferir-no-app/config.mjs devolver "<scratchpad>/copia-config"
   ```
   O resultado tem que ser `igual` nos dois arquivos. Antes de devolver, o script guarda os arquivos daquele momento em `<pasta>/antes-de-devolver-<data>/`. Assim, nada que o usuário tenha feito se perde de vez.

Se o app ficar aberto para o usuário testar, não devolva nada: o que ele fizer no teste é dele.

## Depois

Rode `npm run checar` (tsc, lint, testes e cargo ao mesmo tempo) antes de dar a tarefa por concluída.
