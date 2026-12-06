import assert from 'node:assert/strict';
import { test } from 'node:test';

import { THEMES } from '../src/constants/theme.ts';
import { ACCENTS, contrast, PRIMARIES, tintHex } from '../src/shared/palette.ts';
import { hasNewer, mergeSettings, mvdDays, parseSettings, prefsOf, pruneSettings } from '../src/shared/settings.ts';

const at = (n) => `2026-11-30T0${n}:00:00.000Z`;

test('iki cihazın farklı ayarları birleşir, aynı ayarda son yazan kazanır', () => {
  const phone = { primary: { v: 'mor', at: at(3) }, name: { v: 'Telefon', at: at(1) } };
  const pc = { accent: { v: 'altin', at: at(2) }, name: { v: 'PC', at: at(2) } };
  const m = mergeSettings(phone, pc);
  assert.deepEqual(m, mergeSettings(pc, phone));
  const p = prefsOf(m);
  assert.deepEqual([p.primary, p.accent, p.name], ['mor', 'altin', 'PC']);
  assert.equal(hasNewer(m, phone), true);
  assert.equal(hasNewer(m, m), false);
  assert.equal(hasNewer(phone, m), false);
});

test('bozuk veya bilinmeyen kayıtlar atılır, varsayılanlar geçerli kalır', () => {
  const s = parseSettings({
    showBrief: { v: 'evet', at: at(1) },
    name: { v: 'x'.repeat(80), at: at(1) },
    themeMode: { v: 'mor', at: at(1) },
    accent: { v: 'altin', at: 'dün' },
    hack: { v: 1, at: at(1) },
    'mvd:bozuk': { v: true, at: at(1) },
    'mvd:2026-11-30': { v: true, at: at(1) },
    primary: null,
    toString: { v: 'x', at: at(1) },
  });
  assert.deepEqual(Object.keys(s).sort(), ['mvd:2026-11-30', 'name', 'themeMode']);
  const p = prefsOf(s);
  assert.equal(p.showBrief, true);
  assert.equal(p.themeMode, 'auto');
  assert.equal(p.accent, 'turuncu');
  assert.equal(p.name.length, 24);
  assert.deepEqual(mvdDays(s), { '2026-11-30': true });
  for (const bad of [null, 'x', [], 3]) assert.deepEqual(parseSettings(bad), {});
});

test('eski zor gün işaretleri temizlenir, ayarlar kalır', () => {
  const s = { 'mvd:2026-01-01': { v: true, at: at(1) }, 'mvd:2026-11-30': { v: true, at: at(1) }, name: { v: 'A', at: at(1) } };
  assert.deepEqual(Object.keys(pruneSettings(s, '2026-11-01')).sort(), ['mvd:2026-11-30', 'name']);
});

test('varsayılan renk seçimi temayı değiştirmez', () => {
  assert.equal(tintHex(THEMES.day.primary, PRIMARIES.turkuaz), THEMES.day.primary);
});

test('her renk seçeneğinde yazılar okunur kalır', () => {
  for (const base of Object.values(THEMES)) {
    for (const [id, tint] of Object.entries(PRIMARIES)) {
      const c = (k) => tintHex(base[k], tint);
      const label = `${base.mode}/${id}`;
      assert.ok(contrast(c('text'), c('bg')) >= 7, `${label} text ${contrast(c('text'), c('bg'))}`);
      assert.ok(contrast(c('textDim'), c('surface')) >= 4.5, `${label} dim ${contrast(c('textDim'), c('surface'))}`);
      assert.ok(contrast(c('primary'), c('surface')) >= 2.9, `${label} primary ${contrast(c('primary'), c('surface'))}`);
    }
    for (const [id, tint] of Object.entries(ACCENTS)) {
      const r = contrast(tintHex(base.accent, tint), base.onAccent);
      assert.ok(r >= 4.5, `${base.mode}/${id} onAccent ${r}`);
    }
  }
});

test('kaldırılan Klasik görünüm Cam’a döner; Piksel korunur', () => {
  const at = '2026-12-01T00:00:00Z';
  assert.equal(prefsOf({ look: { v: 'classic', at } }).look, 'glass');
  assert.equal(prefsOf({ look: { v: 'pixel', at } }).look, 'glass');
});
