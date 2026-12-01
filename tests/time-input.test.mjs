// Elle saat ve süre girişi
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { composeTime, minuteLabel, monthAt, onlyDigits, parseMinutes, pastedTime } from '../src/shared/time-input.ts';

test('saat: 00:00–23:59 tamamı yazılabilir, dışı reddedilir', () => {
  for (let h = 0; h < 24; h++) for (const m of [0, 1, 29, 59]) assert.equal(composeTime(String(h), String(m)), `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  assert.equal(composeTime('16', ''), '16:00');
  assert.equal(composeTime('', ''), null);
  for (const [h, m] of [['24', '00'], ['12', '60'], ['', '30'], ['a', '1'], ['-1', '0'], ['123', '0']]) assert.equal(composeTime(h, m), undefined);
});

test('yapıştırılan saat yazımları', () => {
  assert.equal(pastedTime('15:30'), '15:30');
  assert.equal(pastedTime('9.05'), '09:05');
  assert.equal(pastedTime('2359'), '23:59');
  for (const x of ['7', '99:10', '25.00', 'öğlen', '2460']) assert.equal(pastedTime(x), null);
});

test('dakika: 1…üst sınır', () => {
  assert.equal(parseMinutes('37'), 37);
  assert.equal(parseMinutes('1440'), 1440);
  assert.equal(parseMinutes(''), null);
  for (const x of ['0', '1441', '1.5', '-3', 'on']) assert.equal(parseMinutes(x), undefined);
  assert.equal(parseMinutes('90', 60), undefined);
  assert.equal(onlyDigits('1a2b3', 2), '12');
  assert.deepEqual([5, 60, 95, 0].map(minuteLabel), ['5 dk', '1 sa', '1 sa 35 dk', '0 dk']);
  assert.equal(monthAt(2027, 3), '2027-03');
});
