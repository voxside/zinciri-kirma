// Derlemeden sonra: dist/sw.js içine derleme kimliğini ve önbelleğe alınacak dosyaları yazar.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] ?? 'dist');
const list = (dir) => {
  const full = path.join(dist, dir);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full, { withFileTypes: true, recursive: true }).filter((f) => f.isFile()).map((f) => '/' + path.relative(dist, path.join(f.parentPath, f.name)).split(path.sep).join('/'));
};
const assets = [...list('_expo/static'), ...list('icons')].filter((f) => !f.endsWith('.map')).sort();
if (!assets.some((f) => /entry-[a-f0-9]+\.js$/.test(f))) throw new Error('Derleme bulunamadı: ' + dist);

const hash = createHash('sha256');
for (const f of [...assets, '/index.html']) hash.update(f).update(fs.readFileSync(path.join(dist, f)));
const build = hash.digest('hex').slice(0, 12);

const file = path.join(dist, 'sw.js');
const src = fs.readFileSync(file, 'utf8');
const out = src.replace(/const BUILD = '[^']*'/, `const BUILD = '${build}'`).replace(/\/\*liste\*\/[\s\S]*?\/\*son\*\//, `/*liste*/ ${JSON.stringify(assets)} /*son*/`);
if (!out.includes(build) || !out.includes('entry-')) throw new Error('sw.js damgalanamadı');
fs.writeFileSync(file, out);
console.log(`sw.js: ${build}, ${assets.length} dosya`);
