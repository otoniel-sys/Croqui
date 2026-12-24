/**
 * `npm run checar`: roda tsc, lint, testes e cargo test ao mesmo tempo e mostra um resumo.
 * `npm run checar -- --rapido` pula o cargo (o Rust leva mais tempo para compilar).
 * O texto inteiro de cada um fica em `logs/checar/` (ignorado pelo Git). Sai com erro se algum falhar.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(import.meta.dirname, '..');
const pastaLogs = join(raiz, 'logs', 'checar');
const rapido = process.argv.includes('--rapido');
const LINHAS_NO_ERRO = 40;
/** Códigos de cor do terminal, que alguns programas mandam mesmo sem terminal. */
const COR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

const tarefas = [
  { nome: 'tsc', comando: 'npx tsc --noEmit', resumo: null },
  { nome: 'lint', comando: 'npm run lint', resumo: null },
  { nome: 'testes', comando: 'npm test', resumo: /Tests\s+\d+.*/ },
  ...(rapido ? [] : [{ nome: 'cargo', comando: 'cargo test', pasta: 'src-tauri', resumo: /test result: .*/ }]),
];

function rodar({ nome, comando, pasta }) {
  const inicio = Date.now();
  return new Promise((resolver) => {
    const filho = spawn(comando, { cwd: join(raiz, pasta ?? ''), shell: true, env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' } });
    let saida = '';
    filho.stdout.on('data', (parte) => (saida += parte));
    filho.stderr.on('data', (parte) => (saida += parte));
    filho.on('close', (codigo) => resolver({ nome, codigo: codigo ?? 1, saida: saida.replace(COR, ''), segundos: (Date.now() - inicio) / 1000 }));
  });
}

mkdirSync(pastaLogs, { recursive: true });
const resultados = await Promise.all(tarefas.map(rodar));

let falhou = false;
for (const [i, r] of resultados.entries()) {
  writeFileSync(join(pastaLogs, `${r.nome}.log`), r.saida);
  const ok = r.codigo === 0;
  falhou ||= !ok;
  const resumo = tarefas[i].resumo ? (r.saida.match(tarefas[i].resumo)?.[0] ?? '').trim() : '';
  console.log(`${ok ? 'ok    ' : 'FALHOU'} ${r.nome.padEnd(6)} ${r.segundos.toFixed(1).padStart(5)} s  ${resumo}`);
  if (!ok) {
    console.log(r.saida.trimEnd().split(/\r?\n/).slice(-LINHAS_NO_ERRO).map((linha) => `    ${linha}`).join('\n'));
  }
}
console.log(falhou ? `\nAlgo falhou. Texto completo em logs/checar/.` : '\nTudo certo.');
process.exitCode = falhou ? 1 : 0;
