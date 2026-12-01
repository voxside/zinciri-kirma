import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { makeSkin, PIXEL_TONES } from '../src/constants/skin.ts';
import { THEMES } from '../src/constants/theme.ts';
import { contrast, PRIMARIES, tintHex } from '../src/shared/palette.ts';

const px = makeSkin('pixel', PIXEL_TONES.night);
const soft = makeSkin('classic', PIXEL_TONES.night);

test('piksel: keskin köşe, ızgaraya oturan kenar, bulanıklıksız gölge', () => {
  assert.deepEqual(Object.values(px.r), [0, 0, 0, 0, 0]);
  assert.equal(px.round(22), 0);
  assert.deepEqual([1, 1.5, 2, 3, 5].map(px.edge), [2, 2, 2, 3, 3]);
  assert.equal(px.step(4).boxShadow, `4px 4px 0px ${PIXEL_TONES.night.shade}`);
  for (const part of px.frame('#112233').boxShadow.split(',')) assert.match(part.trim(), / 0px #112233$/);
});

test('klasik görünüm önceki değerlerini korur', () => {
  assert.deepEqual(soft.r, { sm: 8, md: 12, lg: 18, xl: 24, pill: 999 });
  assert.equal(soft.round(22), 22);
  assert.equal(soft.edge(1.5), 1.5);
  assert.deepEqual(soft.step(4), {});
});

test('yazı ölçeği: hiçbir metin 12 pikselin altına inmez, satır boyu yazıdan büyüktür', () => {
  for (const s of [px, soft]) {
    for (const k of Object.values(s.type)) {
      assert.ok(k.fontSize >= 12);
      assert.ok(k.lineHeight >= k.fontSize * 1.2);
    }
  }
  assert.equal(px.type.body.fontFamily, undefined, 'gövde metni okunaklı sistem yazısı kalır');
});

test('piksel kenarlığı her ana renkte eskisinden belirgin', () => {
  for (const mode of ['day', 'night']) {
    const base = THEMES[mode];
    for (const tint of Object.values(PRIMARIES)) {
      const surface = tintHex(base.surface, tint);
      const now = contrast(tintHex(PIXEL_TONES[mode].border, tint), surface);
      assert.ok(now > contrast(tintHex(base.border, tint), surface), `${mode} ${tint.label}`);
      assert.ok(now >= 1.9, `${mode} ${tint.label}: ${now.toFixed(2)}`);
    }
  }
});

// Geometri çizen dosyalar (halka, alev, konfeti) gerçekten daire kullanır.
const GEOMETRY = new Set(['chain-ring.tsx', 'chain-scene.tsx', 'streak-fire.tsx', 'celebration.tsx', 'pixel-ring.tsx']);
test('bileşenler köşe ve kenarı sabit sayıyla yazmaz', () => {
  const bad = [];
  for (const e of readdirSync('src', { recursive: true, withFileTypes: true })) {
    if (!e.name.endsWith('.tsx') || GEOMETRY.has(e.name)) continue;
    const text = readFileSync(join(e.parentPath, e.name), 'utf8');
    for (const m of text.matchAll(/(border\w*Radius|border\w*Width): [1-9][0-9.]*/g)) bad.push(`${e.name}: ${m[0]}`);
    if (/shadowRadius/.test(text)) bad.push(`${e.name}: bulanık gölge`);
  }
  assert.deepEqual(bad, []);
});
