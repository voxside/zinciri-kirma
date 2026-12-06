// Sonsuz saat tekerleği: 23 → 00 ve 00 → 23 kesintisiz; durulan yer hep orta kopyaya döner.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { HOUR_VALUES, LOOP_COPIES, loopLength, loopStart, minuteValues, needsRecenter, recenter, stepValue, wrapIndex } from '../src/shared/wheel-loop.ts';

const n = HOUR_VALUES.length;
const at = (i) => HOUR_VALUES[wrapIndex(i, n)];

test('tekerlek orta kopyadan başlar, iki yanda en az iki tam tur yer kalır', () => {
  assert.equal(LOOP_COPIES, 5);
  assert.equal(loopLength(n), 120);
  const s = loopStart(n, 8);
  assert.equal(at(s), 8);
  assert.equal(s, 2 * 24 + 8);
  assert.ok(s >= 2 * n && loopLength(n) - 1 - s >= 2 * n - 1);
});

test('23 → 00 → 01 ileri, 01 → 00 → 23 geri: satırlar sınırda durmaz', () => {
  const s = loopStart(n, 22);
  assert.deepEqual([0, 1, 2, 3].map((k) => at(s + k)), [22, 23, 0, 1]);
  const b = loopStart(n, 1);
  assert.deepEqual([0, 1, 2, 3].map((k) => at(b - k)), [1, 0, 23, 22]);
});

test('orta kopyanın dışına çıkınca aynı değerin ortadaki yerine sessizce geçilir', () => {
  const mid = loopStart(n, 0);
  for (const i of [mid - 1, mid + n, 3, loopLength(n) - 1]) {
    assert.equal(needsRecenter(i, n), true, `satır ${i}`);
    const c = recenter(i, n);
    assert.equal(at(c), at(i), 'görünen değer değişmez');
    assert.equal(needsRecenter(c, n), false);
  }
  assert.equal(needsRecenter(mid + 5, n), false);
});

test('erişilebilirlik adımı uçta başa sarar; dakika sütunu da döngüdedir', () => {
  assert.equal(stepValue(HOUR_VALUES, 23, 1), 0);
  assert.equal(stepValue(HOUR_VALUES, 0, -1), 23);
  const five = minuteValues(5);
  assert.deepEqual(five.slice(-2), [50, 55]);
  assert.equal(stepValue(five, 55, 1), 0);
  assert.equal(minuteValues(1).length, 60);
  assert.equal(stepValue(minuteValues(1), 0, -1), 59);
});
