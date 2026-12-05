import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseLaunch } from '../src/shared/launch.ts';

test('kestirme adresleri: sorgu ve # aynı çalışır, bilinmeyen yok sayılır', () => {
  for (const [s, h] of [['?quick=1', ''], ['?view=today', ''], ['?view=BUGUN', ''], ['', '#quick=1'], ['', '#/view=today'], ['', '#?quick=true']]) assert.deepEqual(parseLaunch(s, h), { quick: true, path: null }, s + h);
  assert.deepEqual(parseLaunch('?view=takvim', ''), { quick: false, path: '/calendar' });
  assert.deepEqual(parseLaunch('?view=notlar', ''), { quick: false, path: '/memory' });
  assert.deepEqual(parseLaunch('?view=ayarlar', ''), { quick: false, path: '/settings' });
  assert.deepEqual(parseLaunch('?view=kestirmeler', ''), { quick: false, path: '/shortcuts' });
  assert.deepEqual(parseLaunch('?view=lists&quick=1', ''), { quick: true, path: null });
  for (const s of ['', '?quick=0', '?view=../../x', '?view=__proto__', '?view=constructor', '?utm=1']) assert.deepEqual(parseLaunch(s, ''), { quick: false, path: null }, s);
  assert.deepEqual(parseLaunch('', '#bolum'), { quick: false, path: null });
});
