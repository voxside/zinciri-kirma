import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { makeSkin, PIXEL_TONES, VEIL } from '../src/constants/skin.ts';
import { THEMES } from '../src/constants/theme.ts';
import { ICON_PX, iconPath, ICONS } from '../src/pixel/icon-art.ts';
import { contrast, PRIMARIES, tintHex } from '../src/shared/palette.ts';

const px = makeSkin('pixel', PIXEL_TONES.night);
const glass = makeSkin('glass', PIXEL_TONES.night);

test('piksel: keskin köşe, ızgaraya oturan kenar, bulanıklıksız gölge', () => {
  assert.deepEqual(Object.values(px.r), [0, 0, 0, 0, 0]);
  assert.equal(px.round(22), 0);
  assert.deepEqual([1, 1.5, 2, 3, 5].map(px.edge), [2, 2, 2, 3, 3]);
  assert.equal(px.step(4).boxShadow, `4px 4px 0px ${PIXEL_TONES.night.drop}`);
  for (const x of [px.panel(), px.sunken(), px.raised('#112233')]) {
    // Her katmanın bulanıklığı 0: yumuşak gölge yok.
    for (const part of x.boxShadow.split(/, (?=inset)/)) assert.match(part, /^inset (-?\d+px ){2}0px /);
  }
});

test('cam: büyük köşe, ince ışık kenarı, bulanıklık yalnızca açılır panelde', () => {
  assert.deepEqual(glass.r, { sm: 14, md: 20, lg: 28, xl: 34, pill: 999 });
  assert.equal(glass.round(22), 22);
  assert.deepEqual([1, 1.5, 2, 3].map(glass.edge), [1, 1, 1, 2]);
  for (const x of [glass.step(4), glass.panel(), glass.sunken(), glass.raised('#000000')]) {
    assert.ok(x.boxShadow);
    assert.equal(x.backdropFilter, undefined);
  }
  assert.ok(glass.sheet().backdropFilter);
  assert.deepEqual(px.sheet(), {});
});

test('yazı ölçeği: hiçbir metin 12 pikselin altına inmez, satır boyu yazıdan büyüktür', () => {
  for (const s of [px, glass]) {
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

test('simgeler 12×12 ve boş değil', () => {
  for (const [name, rows] of Object.entries(ICONS)) {
    assert.equal(rows.length, ICON_PX, name);
    for (const row of rows) assert.match(row, /^[.#]{12}$/, name);
    assert.ok(iconPath(name).length > 20, name);
  }
});

test('manzara örtülüyken kart dışı yazı okunur (en koyu/en açık zeminde bile 4,5)', () => {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const worst = { day: [17, 50, 36], night: [240, 150, 110] };
  for (const mode of ['day', 'night']) {
    const base = THEMES[mode];
    for (const tint of Object.values(PRIMARIES)) {
      const bg = rgb(tintHex(base.bg, tint));
      const mixed = '#' + bg.map((v, i) => Math.round(v * VEIL[mode] + worst[mode][i] * (1 - VEIL[mode])).toString(16).padStart(2, '0')).join('');
      for (const k of ['text', 'textDim']) {
        const c = contrast(tintHex(base[k], tint), mixed);
        assert.ok(c >= 4.5, `${mode} ${tint.label} ${k}: ${c.toFixed(2)}`);
      }
    }
  }
});
