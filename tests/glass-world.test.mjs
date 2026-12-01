// Cam görünümde piksel dünyanın üstündeki saydam kartların yazısı günün her saatinde okunur mu?
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GLASS } from '../src/constants/skin.ts';
import { glassSky } from '../src/pixel/world/glass-sky.ts';
import { paintClouds, paintLand, paintSky, worldLayout } from '../src/pixel/world/paint.ts';
import { atmosphereAt } from '../src/shared/atmosphere.ts';
import { contrast } from '../src/shared/palette.ts';
import { skyAt } from '../src/shared/sky.ts';

const hex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const sizes = [[107, 207], [130, 281], [144, 311], [360, 225]];
const lands = new Map(sizes.map((s) => [s, paintLand(worldLayout(...s), { flowers: 20, colors: [[255, 138, 61], [255, 255, 255]] })]));

/** Yazı satırı boyunda (8×5) blok ortalamaları */
function* blocks(w, h, from, to, pixel) {
  for (let y = Math.floor(h * from); y + 5 <= h * to; y += 5)
    for (let x = 0; x + 8 <= w; x += 8) {
      const s = [0, 0, 0];
      for (let j = 0; j < 5; j++) for (let i = 0; i < 8; i++) pixel(x + i, y + j).forEach((v, k) => (s[k] += v / 40));
      yield { x, y, c: s };
    }
}

test('kartların altındaki çayır ve gökyüzü: yazılar okunur', () => {
  const low = {};
  for (let m = 0; m < 1440; m += 15) {
    const at = atmosphereAt(m);
    const g = GLASS[at.mode];
    const sky = glassSky(skyAt(m), at);
    const glass = (c) => hex(c.map((v) => v + (255 - v) * g.alpha));
    const check = (zone, c, where) => {
      const bg = glass(c);
      for (const [k, floor] of [['text', 4.5], ['textDim', 4.5], ['accentText', 3], ['danger', 3], ...(zone === 'alt' ? [['textFaint', 3]] : [])]) {
        const v = contrast(g[k], bg);
        const id = `${zone} ${at.mode} ${k}`;
        if (!(v >= low[id]?.v)) low[id] = { v, where };
        if (!process.env.OLC) assert.ok(v >= floor, `${id} ${v.toFixed(2)} ${where} ${bg}`);
      }
    };
    for (const s of sizes) {
      const [w, h] = s;
      const L = worldLayout(w, h);
      const land = lands.get(s).data;
      for (const b of blocks(w, h, 0.76, 1, (x, y) => [0, 1, 2].map((k) => land[(x + y * w) * 4 + k] * sky.light[k]))) check('alt', b.c, `${m} ${s} ${b.x},${b.y}`);
      if (m % 60) continue;
      const r = paintSky(L, sky, { phase: 0.5, rainbow: false });
      const cl = [0, 1].map((d) => paintClouds(L, sky, d, 0));
      const px = (x, y) => {
        let c = [0, 1, 2].map((k) => r.data[(x + y * w) * 4 + k]);
        for (const q of cl) { const i = (x + y * q.w) * 4; const a = q.data[i + 3] / 255; c = c.map((v, k) => v + (q.data[i + k] - v) * a); }
        return c;
      };
      for (const b of blocks(w, h, 0, 0.19, px)) check('üst', b.c, `${m} ${s} ${b.x},${b.y}`);
    }
  }
  if (process.env.OLC) for (const [k, v] of Object.entries(low)) console.log(k, v.v.toFixed(2), v.where);
});

test('gündüz ay/yıldız, gece güneş yok; ışık gündüz aydınlık gece koyu', () => {
  for (let m = 0; m < 1440; m += 5) {
    const at = atmosphereAt(m);
    const s = glassSky(skyAt(m), at);
    if (at.mode === 'day') assert.ok(!s.moon && s.stars === 0 && Math.min(...s.light) > 0.7);
    else assert.ok(!s.sun && Math.max(...s.light) <= 0.45);
  }
});
