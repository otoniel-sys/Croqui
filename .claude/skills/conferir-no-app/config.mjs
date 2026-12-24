// Guarda e devolve, byte a byte, as configurações do usuário antes e depois de conferir pela tela.
// Uso:
//   node config.mjs guardar <pasta>    copia biblioteca.json e banco.json e grava o sha1 de cada um
//   node config.mjs conferir <pasta>   diz se os arquivos atuais são iguais aos guardados
//   node config.mjs devolver <pasta>   põe os guardados de volta e confere
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ARQUIVOS = ['biblioteca.json', 'banco.json'];
const origem = path.join(process.env.APPDATA ?? '', 'com.croqui.app');
const [, , acao, pasta] = process.argv;
if (!['guardar', 'conferir', 'devolver'].includes(acao) || !pasta) {
  console.error('Uso: node config.mjs guardar|conferir|devolver <pasta>');
  process.exit(2);
}

const sha1 = (arquivo) => (fs.existsSync(arquivo) ? createHash('sha1').update(fs.readFileSync(arquivo)).digest('hex') : 'ausente');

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
  fs.mkdirSync(pasta, { recursive: true });
  for (const nome of ARQUIVOS) {
    const de = path.join(origem, nome);
    if (fs.existsSync(de)) fs.copyFileSync(de, path.join(pasta, nome));
    console.log(`${nome}: ${sha1(de)}`);
  }
} else if (acao === 'devolver') {
  for (const nome of ARQUIVOS) {
    const de = path.join(pasta, nome);
    if (fs.existsSync(de)) fs.copyFileSync(de, path.join(origem, nome));
  }
  process.exitCode = conferir() ? 0 : 1;
} else {
  process.exitCode = conferir() ? 0 : 1;
}
