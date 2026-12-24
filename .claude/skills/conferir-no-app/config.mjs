// Guarda e devolve, byte a byte, as configurações do usuário antes e depois de conferir pela tela.
// Uso:
//   node config.mjs guardar <pasta> [--forcar]  copia biblioteca.json e banco.json; recusa se a pasta
//                                                já tem uma cópia (--forcar troca a cópia)
//   node config.mjs conferir <pasta>             diz se os arquivos atuais são iguais aos guardados
//   node config.mjs devolver <pasta>             guarda os atuais em <pasta>/antes-de-devolver-<data>/,
//                                                põe os guardados de volta e confere
// Nada é apagado: toda troca deixa uma cópia do que estava antes.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ARQUIVOS = ['biblioteca.json', 'banco.json'];
const [, , acao, pasta] = process.argv;
const forcar = process.argv.includes('--forcar');
if (!['guardar', 'conferir', 'devolver'].includes(acao) || !pasta) {
  console.error('Uso: node config.mjs guardar|conferir|devolver <pasta> [--forcar]');
  process.exit(2);
}
if (!process.env.APPDATA) {
  console.error('APPDATA não está definido: não sei onde fica a configuração do Croqui.');
  process.exit(2);
}
const origem = path.join(process.env.APPDATA, 'com.croqui.app');

const sha1 = (arquivo) => (fs.existsSync(arquivo) ? createHash('sha1').update(fs.readFileSync(arquivo)).digest('hex') : 'ausente');

/** Copia por um arquivo temporário e troca de nome: uma interrupção nunca deixa o destino pela metade. */
function copiar(de, para) {
  const temporario = `${para}.tmp-${process.pid}`;
  fs.copyFileSync(de, temporario);
  fs.renameSync(temporario, para);
}

function conferir() {
  let iguais = true;
  for (const nome of ARQUIVOS) {
    const atual = sha1(path.join(origem, nome));
    const guardado = sha1(path.join(pasta, nome));
    const igual = atual === guardado;
    iguais &&= igual;
    console.log(`${igual ? 'igual    ' : 'DIFERENTE'} ${nome}  ${atual.slice(0, 10)} / guardado ${guardado.slice(0, 10)}`);
  }
  return iguais;
}

if (acao === 'guardar') {
  const jaTem = ARQUIVOS.some((nome) => fs.existsSync(path.join(pasta, nome)));
  if (jaTem && !forcar) {
    console.error(`${pasta} já tem uma cópia. Use outra pasta, ou --forcar se tiver certeza de que ela não serve mais.`);
    process.exit(2);
  }
  fs.mkdirSync(pasta, { recursive: true });
  for (const nome of ARQUIVOS) {
    const de = path.join(origem, nome);
    if (fs.existsSync(de)) copiar(de, path.join(pasta, nome));
    console.log(`${nome}: ${sha1(de)}`);
  }
} else if (acao === 'devolver') {
  const antes = path.join(pasta, `antes-de-devolver-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  fs.mkdirSync(antes, { recursive: true });
  for (const nome of ARQUIVOS) {
    const atual = path.join(origem, nome);
    if (fs.existsSync(atual)) copiar(atual, path.join(antes, nome));
  }
  console.log(`Os arquivos de agora ficaram em ${antes}.`);
  for (const nome of ARQUIVOS) {
    const de = path.join(pasta, nome);
    if (fs.existsSync(de)) copiar(de, path.join(origem, nome));
  }
  process.exitCode = conferir() ? 0 : 1;
} else {
  process.exitCode = conferir() ? 0 : 1;
}
