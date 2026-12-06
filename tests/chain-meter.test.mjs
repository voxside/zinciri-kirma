// Zincir emojisi göstergesi: zincir kırılmadıkça halkalar çoğalır, parıltı güçlenir; kırılınca sıfırdan başlar.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { chainMeter, chainMeterLabel, LINK_DAYS, MAX_LINKS } from '../src/shared/chain-meter.ts';

test('halka sayısı zincirle birlikte artar ve hiç geri gitmez', () => {
  let prev = 0;
  for (let d = 0; d <= 120; d++) {
    const m = chainMeter(d);
    assert.ok(m.links >= prev, `${d}. gün`);
    prev = m.links;
  }
  assert.deepEqual([0, 1, 2, 3, 4, 5, 7, 13, 14, 29, 30, 365].map((d) => chainMeter(d).links), [0, 1, 2, 3, 3, 4, 5, 5, 6, 6, 7, 7]);
  assert.equal(MAX_LINKS, LINK_DAYS.length);
});

test('güç basamağı: yeni → ısınıyor → güçlü → altın', () => {
  assert.deepEqual([0, 1, 3, 7, 30].map((d) => chainMeter(d).tier), ['none', 'start', 'warm', 'hot', 'gold']);
});

test('sonraki halka ve ekran okuyucu cümlesi', () => {
  assert.equal(chainMeter(5).next, 7);
  assert.equal(chainMeter(30).next, null);
  assert.equal(chainMeterLabel(chainMeter(5)), '5 günlük zincir, 4 halka. 2 gün sonra yeni halka.');
  assert.match(chainMeterLabel(chainMeter(0)), /ilk halka/);
  assert.match(chainMeterLabel(chainMeter(40)), /en güçlü/);
});

test('bozuk değerler sıfır sayılır', () => {
  assert.equal(chainMeter(-3).links, 0);
  assert.equal(chainMeter(Number.NaN).days, 0);
  assert.equal(chainMeter(2.9).days, 2);
});
