// Refaz em sw.js a lista de arquivos e a versão (resumo do conteúdo). Rode antes de publicar: node pulse/sw-lista.mjs public/pulse
// Com --conferir só diz se está em dia (usado nos testes).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const pasta = process.argv.slice(2).find((a) => !a.startsWith('--'));
const aqui = pasta ? path.resolve(pasta) : path.dirname(fileURLToPath(import.meta.url));
const FORA = /(\.test\.mjs|\.e2e\.js|e2e\.js|\.md|amostra.*\.json|prototipo\.html|^estilo\.css|^v2\.css|^app-v2\.css|^sw\.js|^sw-lista\.mjs|(^|\/)\.)/;
const listar = (d) => readdirSync(path.join(aqui, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (['figuras', 'telas', 'img', 'icones'].includes(e.name) ? listar(path.posix.join(d, e.name)) : []) : [path.posix.join(d, e.name)])).filter((f) => !FORA.test(f) && /\.(js|css|html|webp|png|webmanifest)$/.test(f)).sort();
const lista = listar('.');
const soma = createHash('sha256');
for (const f of lista) soma.update(f).update(readFileSync(path.join(aqui, f)));
const sw = path.join(aqui, 'sw.js'), antes = readFileSync(sw, 'utf8');
const depois = antes.replace(/const VERSAO = '[^']*';/, `const VERSAO = '${soma.digest('hex').slice(0, 10)}';`).replace(/const ARQUIVOS = \[[^\]]*\];/, `const ARQUIVOS = [\n${lista.map((f) => `  './${f}',`).join('\n')}\n];`);
if (process.argv.includes('--conferir')) { if (antes !== depois) { console.error('sw.js desatualizado: rode node sw-lista.mjs'); process.exit(1); } } else { writeFileSync(sw, depois); console.log(`${lista.length} arquivos`); }
