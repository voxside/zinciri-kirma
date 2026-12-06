// Su barı (kenardaki cam tüp): varsayılan 2,5 L hedef, bardak (250 ml) ve yarım şişe (500 ml), gün bazlı kayıt.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addMl, GLASS_ML, HALF_BOTTLE_ML, litres, waterRatio, waterStatus } from '../src/shared/water.ts';
import { clampWaterGoal, DEFAULT_PREFS, parseSettings, prefsOf, pruneSettings, WATER_GOAL, waterEntry, waterOf } from '../src/shared/settings.ts';

const at = '2026-12-06T08:00:00.000Z';

test('varsayılan hedef 2,5 L; bardak 250 ml, yarım şişe 500 ml', () => {
  assert.equal(DEFAULT_PREFS.waterGoal, 2500);
  assert.equal(prefsOf({}).waterGoal, 2500);
  assert.equal(GLASS_ML, 250);
  assert.equal(HALF_BOTTLE_ML, 500);
  assert.equal(litres(2500), '2,5 L');
  assert.equal(litres(1250), '1,25 L');
  assert.equal(litres(0), '0 L');
  assert.equal(litres(10000), '10 L');
});

test('ekleme ve geri alma: sıfırın altına inmez, günlük üst sınırı aşmaz', () => {
  let ml = 0;
  ml = addMl(ml, GLASS_ML);
  ml = addMl(ml, HALF_BOTTLE_ML);
  assert.equal(ml, 750);
  assert.equal(addMl(ml, -GLASS_ML), 500);
  assert.equal(addMl(100, -GLASS_ML), 0);
  assert.equal(addMl(9900, HALF_BOTTLE_ML), 10000);
  assert.equal(waterRatio(1250, 2500), 0.5);
  assert.equal(waterRatio(4000, 2500), 1);
  assert.equal(waterStatus(2500, 2500), 'Hedef tamam, harikasın!');
  assert.equal(waterStatus(1500, 2500), 'Hedefe 1 L kaldı');
});

test('her gün kendi kaydında: yeni gün sıfırdan başlar', () => {
  const s = parseSettings({ [waterEntry('2026-12-05')]: { v: 2000, at }, [waterEntry('2026-12-06')]: { v: 750, at } });
  assert.equal(waterOf(s, '2026-12-05'), 2000);
  assert.equal(waterOf(s, '2026-12-06'), 750);
  assert.equal(waterOf(s, '2026-12-07'), 0);
});

test('bozuk su kayıtları ve hedefler atılır ya da düzeltilir', () => {
  const s = parseSettings({
    [waterEntry('2026-12-06')]: { v: 250.5, at },
    [waterEntry('dün')]: { v: 250, at },
    [waterEntry('2026-12-05')]: { v: 999999, at },
    waterGoal: { v: 3333, at },
  });
  assert.deepEqual(Object.keys(s), ['waterGoal']);
  assert.equal(prefsOf(s).waterGoal, 3250);
  assert.equal(clampWaterGoal(200), WATER_GOAL.min);
  assert.equal(clampWaterGoal(9000), WATER_GOAL.max);
  assert.equal(clampWaterGoal(Number.NaN), 2500);
});

test('eski günlerin su kayıtları budanır, ayarlar kalır', () => {
  const s = { [waterEntry('2026-01-01')]: { v: 500, at }, [waterEntry('2026-12-06')]: { v: 500, at }, waterGoal: { v: 3000, at } };
  assert.deepEqual(Object.keys(pruneSettings(s, '2026-11-01')).sort(), [waterEntry('2026-12-06'), 'waterGoal'].sort());
});
