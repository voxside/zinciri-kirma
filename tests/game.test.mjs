import assert from 'node:assert/strict';
import { test } from 'node:test';

import { catMood, chainAtRisk, levelOf, totalXp, xpForLevel } from '../src/shared/game.ts';

test('TP geçmiş günlerden ve bugünden toplanır; bugünün kapanmış kaydı iki kez sayılmaz', () => {
  const days = {
    '2026-11-29': { earnedPoints: 10, status: 'full' },
    '2026-11-30': { earnedPoints: 4, status: 'broken' },
    '2026-12-01': { earnedPoints: 99, status: 'full' },
  };
  assert.equal(totalXp(days, '2026-12-01', { earnedPoints: 3, status: 'in_progress' }), 150 + 40 + 30);
});

test('işareti kaldırmak puanı geri alır', () => {
  const at = (p, s) => totalXp({}, '2026-12-01', { earnedPoints: p, status: s });
  assert.equal(at(5, 'full') - at(3, 'in_progress'), 70);
  assert.equal(at(0, 'in_progress'), 0);
});

test('seviye sınırları', () => {
  assert.deepEqual(levelOf(0), { level: 1, into: 0, need: 100, coins: 0 });
  assert.equal(levelOf(99).level, 1);
  assert.deepEqual(levelOf(100), { level: 2, into: 0, need: 140, coins: 10 });
  assert.equal(levelOf(100 + xpForLevel(2)).level, 3);
  assert.equal(levelOf(-5).level, 1);
});

test('kedinin dört yüzü doluluğa göre değişir', () => {
  assert.equal(catMood(0, true), 'sad');
  assert.equal(catMood(0.01, true), 'calm');
  assert.equal(catMood(0.49, true), 'calm');
  assert.equal(catMood(0.5, true), 'happy');
  assert.equal(catMood(0.99, true), 'happy');
  assert.equal(catMood(1, true), 'joy');
  assert.equal(catMood(0, false), 'calm');
});

test('zincir riski yalnızca akşam ve yarıdan azsa', () => {
  assert.equal(chainAtRisk(0.4, true, 21), true);
  assert.equal(chainAtRisk(0.5, true, 21), false);
  assert.equal(chainAtRisk(0.1, true, 15), false);
  assert.equal(chainAtRisk(0, false, 22), false);
});
