import assert from 'node:assert/strict';
import { test } from 'node:test';

import { catMood, chainAtRisk, chestCoins, chestOf, chests, levelOf, SMALL_CHESTS_FROM, totalXp, xpForLevel } from '../src/shared/game.ts';
import { openedChests, parseSettings } from '../src/shared/settings.ts';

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
  // Sabah hiçbir şey bitmemişken kedi üzgün değil, sakin; akşam olunca üzülür.
  assert.equal(catMood(0, true, 8), 'calm');
  assert.equal(catMood(0, true, 19), 'calm');
  assert.equal(catMood(0, true, 20), 'sad');
  assert.equal(catMood(0.01, true, 22), 'calm');
  assert.equal(catMood(0.49, true, 9), 'calm');
  assert.equal(catMood(0.5, true, 9), 'happy');
  assert.equal(catMood(0.99, true, 9), 'happy');
  assert.equal(catMood(1, true, 23), 'joy');
  assert.equal(catMood(0, false, 23), 'calm');
});

test('zincir riski yalnızca akşam ve yarıdan azsa', () => {
  assert.equal(chainAtRisk(0.4, true, 21), true);
  assert.equal(chainAtRisk(0.5, true, 21), false);
  assert.equal(chainAtRisk(0.1, true, 15), false);
  assert.equal(chainAtRisk(0, false, 22), false);
});

test('sandık yalnızca tam güne çıkar; bugün eksilirse kaybolur, sikkesi de sayılmaz', () => {
  const days = { '2026-11-29': { earnedPoints: 9, status: 'full' }, '2026-11-30': { earnedPoints: 9, status: 'saved' } };
  const full = chests(days, '2026-12-01', { earnedPoints: 9, status: 'full' });
  assert.deepEqual(full.map((c) => c.day), ['2026-11-29', '2026-12-01']);
  const opened = new Set(['2026-12-01']);
  assert.equal(chestCoins(full, opened), chestOf('2026-12-01').coins);
  assert.equal(chestCoins(chests(days, '2026-12-01', { earnedPoints: 3, status: 'in_progress' }), opened), 0);
});

test('sandığın içi güne göre sabit, oranlar beklenen aralıkta', () => {
  assert.deepEqual(chestOf('2026-12-01'), chestOf('2026-12-01'));
  const n = { wood: 0, silver: 0, gold: 0 };
  for (let i = 0; i < 2000; i++) {
    const day = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const c = chestOf(day);
    n[c.kind]++;
    const [lo, hi] = { wood: [8, 15], silver: [20, 35], gold: [50, 80] }[c.kind];
    // Halka ekonomisiyle sandıklar yarıya indi; eski günlerinki değişmez.
    const k = day < SMALL_CHESTS_FROM ? 1 : 0.5;
    assert.ok(c.coins >= Math.round(lo * k) && c.coins <= Math.round(hi * k));
  }
  assert.ok(n.gold > 50 && n.gold < 160, String(n.gold));
  assert.ok(n.silver > 400 && n.silver < 600, String(n.silver));
});

test('açılmış sandık kaydı doğrulanır', () => {
  const at = '2026-12-01T00:00:00.000Z';
  const s = parseSettings({ 'chest:2026-12-01': { v: true, at }, 'chest:dün': { v: true, at }, 'chest:2026-12-02': { v: 99, at } });
  assert.deepEqual(openedChests(s), ['2026-12-01']);
});
