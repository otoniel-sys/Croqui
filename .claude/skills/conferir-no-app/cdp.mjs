// Fala com a janela do Croqui aberta com depuração remota (porta 9222).
// Uso:
//   node cdp.mjs eval "expressão"      roda na página e imprime o resultado
//   node cdp.mjs eval arquivo.js       o mesmo, lendo o código de um arquivo
//   node cdp.mjs foto arquivo.png      tira uma foto da janela
// Código com await precisa estar dentro de (async () => { ... })().
import fs from 'node:fs';

const [, , acao, arg] = process.argv;
if (!['eval', 'foto'].includes(acao) || !arg) {
  console.error('Uso: node cdp.mjs eval "expressão|arquivo.js" | foto arquivo.png');
  process.exit(2);
}

const SEM_PORTA = 'Nenhuma página na porta 9222. O app foi aberto com WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS?';
const alvos = await fetch('http://127.0.0.1:9222/json')
  .then((r) => r.json())
  .catch(() => []);
const alvo = alvos.find((a) => a.type === 'page');
if (!alvo) {
  console.error(SEM_PORTA);
  process.exit(1);
}
const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise((ok) => (ws.onopen = ok));
let id = 0;
const pendentes = new Map();
ws.onmessage = (m) => {
  const dado = JSON.parse(m.data);
  pendentes.get(dado.id)?.(dado);
};
const comando = (method, params = {}) =>
  new Promise((ok) => {
    pendentes.set(++id, ok);
    ws.send(JSON.stringify({ id, method, params }));
  });

if (acao === 'eval') {
  const expression = arg.endsWith('.js') ? fs.readFileSync(arg, 'utf8') : arg;
  const r = await comando('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  const erro = r.result.exceptionDetails;
  const valor = r.result.result?.value;
  console.log(
    erro
      ? `ERRO ${erro.exception?.description ?? JSON.stringify(erro)}`
      : typeof valor === 'string'
        ? valor
        : JSON.stringify(valor),
  );
} else {
  const r = await comando('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(arg, Buffer.from(r.result.data, 'base64'));
  console.log('ok');
}
ws.close();
