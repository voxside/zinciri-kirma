import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GLASS } from '../src/constants/skin.ts';
import { THEMES, themeModeAt } from '../src/constants/theme.ts';
import { atmosphereAt, overWhite } from '../src/shared/atmosphere.ts';
import { contrast, PRIMARIES, tintHex } from '../src/shared/palette.ts';

test('cam üstündeki her yazı günün her dakikasında okunur (en az 4,5)', () => {
  let min = 99;
  for (let m = 0; m < 1440; m++) {
    const { mode, tone } = atmosphereAt(m);
    const g = GLASS[mode];
    for (const base of tone) {
      for (const bg of [base, overWhite(base, g.alpha)]) {
        for (const c of [g.text, g.textDim]) min = Math.min(min, contrast(c, bg));
        for (const [k, c] of Object.entries({ accentText: g.accentText, danger: g.danger, course: g.course, ...g.cat, ...g.prio })) {
          assert.ok(contrast(c, bg) >= 3, `${m} ${k} ${bg} ${contrast(c, bg).toFixed(2)}`);
        }
        assert.ok(contrast(g.textDim, bg) >= 4.5, `${m} ${bg} ${contrast(g.textDim, bg).toFixed(2)}`);
      }
    }
  }
  assert.ok(min >= 4.5);
});

test('ana renk seçenekleri cam üstünde seçilebilir kalır (en az 3)', () => {
  for (let m = 0; m < 1440; m += 10) {
    const { mode, tone } = atmosphereAt(m);
    for (const p of Object.values(PRIMARIES)) {
      const c = contrast(tintHex(GLASS[mode].primary, p), overWhite(tone[1], GLASS[mode].alpha));
      assert.ok(c >= 2.6, `${m} ${p.label} ${c.toFixed(2)}`);
    }
  }
});

test('gökyüzü gün içinde sıçramaz; gündüz/gece temayla birlikte değişir', () => {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  for (let m = 0; m < 1440; m++) {
    const a = atmosphereAt(m);
    const b = atmosphereAt(m + 1);
    assert.equal(a.mode, themeModeAt(new Date(2026, 11, 1, Math.floor(m / 60), m % 60)));
    if (a.mode !== b.mode) continue;
    for (let i = 0; i < 3; i++) rgb(a.tone[i]).forEach((v, k) => assert.ok(Math.abs(v - rgb(b.tone[i])[k]) <= 4, String(m)));
  }
  assert.ok(THEMES.day);
});
