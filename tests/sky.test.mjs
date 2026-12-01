import assert from 'node:assert/strict';
import { test } from 'node:test';

import { themeModeAt } from '../src/constants/theme.ts';
import { paintClouds, paintLand, paintSky, worldLayout } from '../src/pixel/world/paint.ts';
import { isDaylight, moonPhase, skyAt, skyDelta, skyMinute } from '../src/shared/sky.ts';

test('güneş doğar, tepeye çıkar, batar; gece ay devralır', () => {
  assert.equal(skyAt(180).sun, null);
  assert.ok(skyAt(380).sun.alt < 0.3 && skyAt(380).sun.x < 0.2);
  const noon = skyAt(745).sun;
  assert.ok(noon.alt > 0.95 && Math.abs(noon.x - 0.5) < 0.02);
  assert.ok(skyAt(1120).sun.x > 0.85 && skyAt(1120).sun.alt < 0.2);
  assert.equal(skyAt(1300).sun, null);
  assert.ok(skyAt(30).moon.alt > 0.9);
  assert.equal(skyAt(745).moon, null);
  assert.ok(skyAt(0).stars > 0.9 && skyAt(745).stars === 0);
});

test('gökyüzü dakikadan dakikaya sıçramaz (gece yarısı dahil)', () => {
  for (let m = 0; m < 1440; m++) {
    const a = skyAt(m);
    const b = skyAt(m + 1);
    for (const k of ['top', 'mid', 'low', 'cloud']) {
      for (let i = 0; i < 3; i++) assert.ok(Math.abs(a[k][i] - b[k][i]) < 4, `${k} @${m}`);
    }
    for (const body of ['sun', 'moon']) {
      if (a[body] && b[body]) assert.ok(Math.abs(a[body].x - b[body].x) < 0.01);
    }
  }
});

test('gündüz/akşam sınırı temayla aynıdır; sabitlenen görünümde gökyüzü uyar', () => {
  for (let h = 0; h < 24; h++) {
    const mode = themeModeAt(new Date(2026, 11, 1, h, 30));
    assert.equal(isDaylight(h * 60 + 30), mode === 'day', String(h));
  }
  assert.equal(skyMinute(720, 'day'), 720);
  assert.equal(isDaylight(skyMinute(720, 'night')), false);
  assert.equal(isDaylight(skyMinute(1380, 'day')), true);
});

test('saat değişince en kısa yönden kayar', () => {
  assert.equal(skyDelta(1430, 10), 20);
  assert.equal(skyDelta(10, 1430), -20);
  assert.equal(skyDelta(600, 900), 300);
});

test('ay evresi bilinen tarihlerle uyuşur', () => {
  assert.ok(Math.abs(moonPhase(new Date(Date.UTC(2026, 0, 3, 10))) - 0.5) < 0.04); // dolunay
  const n = moonPhase(new Date(Date.UTC(2026, 1, 17, 12))); // yeni ay
  assert.ok(n < 0.04 || n > 0.96);
});

test('manzara: gökyüzü boş kalmaz, yer ufkun altını kaplar, çizim her seferinde aynı', () => {
  for (const [w, h] of [[107, 207], [130, 281], [480, 270], [200, 154]]) {
    const L = worldLayout(w, h);
    const land = paintLand(L, { flowers: 10, colors: [[255, 0, 0]] });
    assert.deepEqual([land.w, land.h], [w, h]);
    for (let x = 0; x < w; x++) {
      assert.equal(land.data[(x + 2 * w) * 4 + 3], 0, 'tepede gökyüzü görünür');
      for (let y = L.horizon + 12; y < h; y++) assert.equal(land.data[(x + y * w) * 4 + 3], 255, `${w}x${h} ${x},${y}`);
    }
    assert.deepEqual(land.data, paintLand(L, { flowers: 10, colors: [[255, 0, 0]] }).data);
    const sky = paintSky(L, skyAt(700), { phase: 0.5, rainbow: true });
    for (let i = 3; i < sky.data.length; i += 4) assert.equal(sky.data[i], 255);
    assert.equal(paintClouds(L, skyAt(700), 0, 0.5).h, h);
  }
});
