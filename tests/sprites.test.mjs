// 2.5D sprite'lar: her dosya var, kodda yazan boy PNG başlığıyla aynı (betik yeniden çalışınca güncellenmeli), yeşil
// perde kalıntısı yok. Kimlikler değişmez; yalnızca hangi kimliğin hangi çizimle göründüğü eşlenir.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { decodePng } from '../scripts/lib/png.mjs';

const root = path.resolve(import.meta.dirname, '..');
const src = fs.readFileSync(path.join(root, 'src/glass/sprites.ts'), 'utf8');
const sizes = Object.fromEntries([...src.matchAll(/^\s+'?([a-z-]+)'?: \[(\d+), (\d+)\],$/gm)].map((m) => [m[1], [+m[2], +m[3]]]));
const files = Object.fromEntries([...src.matchAll(/^\s+'?([a-z-]+)'?: require\('@\/assets\/sprites\/([a-z-]+)\.png'\),$/gm)].map((m) => [m[1], m[2]]));

test('her sprite dosyası var ve boyu kodla aynı', () => {
  assert.ok(Object.keys(files).length >= 20);
  assert.deepEqual(Object.keys(sizes).sort(), Object.keys(files).sort());
  for (const [id, file] of Object.entries(files)) {
    const buf = fs.readFileSync(path.join(root, 'assets/sprites', `${file}.png`));
    assert.deepEqual([buf.readUInt32BE(16), buf.readUInt32BE(20)], sizes[id], id);
  }
});

test('kenarda yeşil perde kalıntısı yok', () => {
  // green-fish pembe balığın yeşile döndürülmüş hali: kendi rengi yeşil, perde kalıntısı değil (kaynağı denetlenir)
  for (const file of Object.values(files).filter((f) => f !== 'green-fish')) {
    const img = decodePng(fs.readFileSync(path.join(root, 'assets/sprites', `${file}.png`)));
    let edge = 0;
    let green = 0;
    for (let i = 0; i < img.width * img.height; i++) {
      const [r, g, b, a] = img.data.subarray(i * 4, i * 4 + 4);
      if (a === 0 || a === 255) continue;
      edge++;
      if (g > Math.max(r, b) + 40) green++;
    }
    assert.ok(green <= edge * 0.002, `${file}: ${green}/${edge}`);
  }
});

test('arka plan ve eşlemeler', () => {
  assert.ok(fs.existsSync(path.join(root, 'assets/backgrounds/scene-master.webp')));
  for (const id of ['piksel', 'nota', 'boncuk', 'zipir', 'bilge', 'pink-fish', 'blue-fish', 'green-fish']) assert.match(src, new RegExp(`: '${id}'`), id);
  assert.match(src, /tac: 'hat-bucket'/, 'Taç kimliği şapka çizimiyle görünür');
});
