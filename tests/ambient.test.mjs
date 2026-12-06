// Günün saatine göre sahne ışığı: dört evre, sıçramasız geçiş, gece yıldız ve ay ışığı.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ambientAt, css, PHASE_LABEL, phaseAt } from '../src/shared/ambient.ts';

test('dört evre: sabah, gündüz, akşam, gece', () => {
  assert.deepEqual([phaseAt(7 * 60), phaseAt(12 * 60), phaseAt(18 * 60 + 30), phaseAt(23 * 60), phaseAt(2 * 60)], ['sabah', 'gunduz', 'aksam', 'gece', 'gece']);
  assert.deepEqual(Object.values(PHASE_LABEL), ['Sabah', 'Gündüz', 'Akşam', 'Gece']);
  assert.equal(phaseAt(1440 + 12 * 60), 'gunduz', 'gün sınırı başa döner');
});

test('gece yıldızlı ve karanlık, gündüz açık; cam parlaması gündüz en güçlü', () => {
  const night = ambientAt(0);
  const day = ambientAt(12 * 60);
  assert.equal(night.stars, 1);
  assert.equal(day.stars, 0);
  assert.ok(night.shade[3] > 0.4, 'gece arka plan kararır');
  assert.equal(day.shade[3], 0, 'gündüz resim olduğu gibi');
  assert.ok(day.glare > night.glare);
  assert.ok(night.water[2][2] > night.water[2][0], 'gece suyu lacivert');
});

test('geçişler sıçramasız: dakikalar arası küçük adımlar', () => {
  let prev = ambientAt(0);
  for (let m = 1; m <= 1440; m++) {
    const a = ambientAt(m);
    assert.ok(Math.abs(a.shade[3] - prev.shade[3]) < 0.02, `${m} gölge`);
    assert.ok(Math.abs(a.stars - prev.stars) < 0.03, `${m} yıldız`);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(a.water[1][i] - prev.water[1][i]) <= 3, `${m} su`);
    prev = a;
  }
  assert.deepEqual(ambientAt(1440), ambientAt(0), '24:00 = 00:00');
});

test('css biçimi', () => {
  assert.equal(css([1, 2, 3, 0.5]), 'rgba(1,2,3,0.5)');
  assert.equal(css([1, 2, 3]), 'rgb(1,2,3)');
});
