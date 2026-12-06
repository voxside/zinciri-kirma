// Su dünyası: saatler (uyku, günaydın), su seviyesi ve yüzüş. Geçişler sıçramasız, canlılar haznenin içinde kalır.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  emptyWorld,
  FACE_BOX,
  fishBehavior,
  greetingNow,
  isSleepTime,
  mainBehavior,
  markGreet,
  NO_GREETS,
  OFF_TARGET,
  SLOTS,
  stepWorld,
  swimTarget,
  waterLevel,
  WATER,
} from '../src/shared/aquarium.ts';

test('uyku 23:00’te başlar, 08:00’de biter', () => {
  assert.equal(isSleepTime(22), false);
  assert.equal(isSleepTime(23), true);
  assert.equal(isSleepTime(3), true);
  assert.equal(isSleepTime(7), true);
  assert.equal(isSleepTime(8), false);
  assert.deepEqual(mainBehavior('happy', 23, false), { mode: 'sleep', face: 'sleep', speed: 0.12 });
  assert.equal(mainBehavior('happy', 8, false).mode, 'swim');
  assert.equal(fishBehavior('joy', 0, false).face, 'sleep');
  // Uzun süredir çalışılmayan alanın canlısı gündüz de uyur
  assert.equal(fishBehavior('asleep', 12, false).mode, 'sleep');
});

test('enerji ruh haline göre: coşkulu hızlı, durgun yavaş', () => {
  const s = (m) => mainBehavior(m, 12, false).speed;
  assert.ok(s('joy') > s('happy') && s('happy') > s('calm') && s('calm') > s('sad'));
  const f = (m) => fishBehavior(m, 12, false).speed;
  assert.ok(f('joy') > f('happy') && f('happy') > f('calm') && f('calm') > f('worried'));
});

test('zincir tehlikesi: su belirgin çekilir, herkes tabanda bitkin yatar; görev bitince dolar', () => {
  const calmDay = waterLevel(0, true, false);
  const risky = waterLevel(0, true, true);
  assert.ok(calmDay >= WATER.min && risky <= WATER.low + 1e-9);
  assert.ok(calmDay - risky > 0.35, 'fark gözle görülür');
  // Akşam görev ilerledikçe biraz toparlanır ama tehlike sürerken gün boyu seviyesinin altında kalır
  assert.ok(waterLevel(0.4, true, true) > risky && waterLevel(0.4, true, true) < calmDay);
  // Görev bittikçe su yükselir
  assert.ok(waterLevel(1, true, false) > waterLevel(0.5, true, false) && waterLevel(0.5, true, false) > calmDay);
  assert.deepEqual(mainBehavior('calm', 21, true), { mode: 'rest', face: 'tired', speed: 0.05 });
  assert.equal(fishBehavior('worried', 21, true).mode, 'rest');
  // Tehlike 23:00'ten sonra da sürerse tabanda uyurlar
  assert.equal(mainBehavior('sad', 23, true).face, 'sleep');
  assert.equal(mainBehavior('sad', 23, true).mode, 'rest');
});

test('Günaydın: uyanınca bir kez; gösterilince o gün için kaydedilir, ertesi sabah yeniden gelir', () => {
  const at = (h) => mainBehavior('happy', h, false);
  const D = '2026-12-05';
  const Y = '2026-12-04';
  assert.equal(greetingNow(at(7), 7, D, Y, NO_GREETS), null, '08:00’den önce Günaydın yok (uyuyor)');
  assert.equal(greetingNow(at(5), 5, D, Y, NO_GREETS), null, 'sabaha karşı İyi geceler de yok');
  assert.deepEqual(greetingNow(at(8), 8, D, Y, NO_GREETS), { kind: 'morning', day: D });
  assert.deepEqual(greetingNow(at(12.5), 12.5, D, Y, NO_GREETS), { kind: 'morning', day: D }, 'uyanmadan sonraki 5 saat içinde');
  assert.equal(greetingNow(at(13), 13, D, Y, NO_GREETS), null, 'öğleden sonra Günaydın yok');
  const log = markGreet(NO_GREETS, 'morning', D);
  assert.equal(greetingNow(at(9), 9, D, Y, log), null, 'aynı gün ikinci kez çıkmaz');
  assert.equal(markGreet(log, 'morning', D), log, 'ikinci kayıt bir şey değiştirmez');
  assert.deepEqual(greetingNow(at(8), 8, '2026-12-06', D, log), { kind: 'morning', day: '2026-12-06' }, 'ertesi sabah yeniden');
  // Zincir tehlikesinde (tabanda bitkin) selam yok
  assert.equal(greetingNow(mainBehavior('calm', 9, true), 9, D, Y, NO_GREETS), null);
});

test('İyi geceler: uyku saatinden bir saat önce başlar, gece yarısını geçse de aynı geceye sayılır, gecede bir kez', () => {
  const at = (h) => mainBehavior('happy', h, false);
  const D = '2026-12-05';
  const N = '2026-12-06';
  assert.equal(greetingNow(at(21.9), 21.9, D, '2026-12-04', NO_GREETS), null);
  assert.deepEqual(greetingNow(at(22), 22, D, '2026-12-04', NO_GREETS), { kind: 'night', day: D });
  let log = markGreet(NO_GREETS, 'night', D);
  assert.equal(greetingNow(at(23.5), 23.5, D, '2026-12-04', log), null, 'aynı gece yeniden çıkmaz');
  assert.equal(greetingNow(at(1), 1, N, D, log), null, 'gece yarısından sonra da aynı gece');
  assert.deepEqual(greetingNow(at(1), 1, N, D, NO_GREETS), { kind: 'night', day: D }, 'gece 01:00’de açılırsa dünkü geceye yazılır');
  assert.equal(greetingNow(at(3), 3, N, D, NO_GREETS), null, '03:00’ten sonra selam yok');
  log = markGreet(log, 'morning', N);
  assert.deepEqual(log, { night: D, morning: N }, 'iki selam ayrı tutulur');
  assert.deepEqual(greetingNow(at(22), 22, N, D, log), { kind: 'night', day: N }, 'ertesi gece yeniden');
});

const geo = { cx: 100, cy: 100, R: 80, main: 76, fish: 34 };
const targets = (b, fb = b) => [swimTarget('main', 0, b), ...['a', 'b', 'c', 'd'].map((id, i) => swimTarget(id, i + 1, fb))];
const run = (w, input, seconds, dt = 1 / 60) => {
  const frames = [];
  for (let s = 0; s < seconds; s += dt) frames.push((w = stepWorld(w, input, dt)));
  return frames;
};

test('yüzüş: canlılar haznenin içinde ve suyun altında kalır, yerinde durmaz', () => {
  const b = mainBehavior('happy', 12, false);
  const input = { targets: targets(b, fishBehavior('happy', 12, false)), geo, level: waterLevel(0, true, false) };
  const start = stepWorld(emptyWorld(input.level), input, 0, true);
  const frames = run(start, input, 40);
  const surfaceY = geo.cy + geo.R * (1 - 2 * input.level);
  for (const f of frames) {
    f.poses.forEach((p, i) => {
      const r = (i ? geo.fish : geo.main) / 2;
      assert.ok(Math.hypot(p.x - geo.cx, p.y - geo.cy) + r * 0.5 <= geo.R + 1e-6, `taşma ${i}`);
      if (i) assert.ok(p.y - r * 0.3 >= surfaceY - 1e-6, `suyun üstünde ${i}`);
    });
  }
  for (let i = 1; i < SLOTS; i++) {
    const xs = frames.map((f) => f.poses[i].x);
    assert.ok(Math.max(...xs) - Math.min(...xs) > geo.R * 0.6, `canlı ${i} yüzüyor`);
    // Bir ara yön değiştirir (bakış çevrilir)
    assert.ok(frames.some((f) => f.poses[i].sx < 0) && frames.some((f) => f.poses[i].sx > 0), `canlı ${i} döner`);
  }
});

test('geçişler sıçramasız: tehlike, uyku ve uyanış karelerinde büyük atlama yok', () => {
  const day = { targets: targets(mainBehavior('happy', 12, false), fishBehavior('happy', 12, false)), geo, level: waterLevel(0.2, true, false) };
  const risk = { targets: targets(mainBehavior('calm', 21, true), fishBehavior('worried', 21, true)), geo, level: waterLevel(0.2, true, true) };
  const night = { targets: targets(mainBehavior('happy', 23, false), fishBehavior('happy', 23, false)), geo, level: waterLevel(0.2, true, false) };
  let w = stepWorld(emptyWorld(day.level), day, 0, true);
  const all = [];
  for (const input of [day, risk, day, night, day]) {
    const frames = run(w, input, 8);
    all.push(...frames);
    w = frames.at(-1);
  }
  let worst = 0;
  for (let n = 1; n < all.length; n++)
    all[n].poses.forEach((p, i) => (worst = Math.max(worst, Math.hypot(p.x - all[n - 1].poses[i].x, p.y - all[n - 1].poses[i].y))));
  assert.ok(worst < geo.R * 0.04, `en büyük adım ${worst.toFixed(2)} px`);
  // Su da yumuşakça iner ve çıkar
  for (let n = 1; n < all.length; n++) assert.ok(Math.abs(all[n].level - all[n - 1].level) < 0.01);
});

test('tehlikede herkes tabana iner ve neredeyse kıpırdamaz; su çekilir', () => {
  const risk = { targets: targets(mainBehavior('calm', 21, true), fishBehavior('worried', 21, true)), geo, level: waterLevel(0, true, true) };
  const frames = run(stepWorld(emptyWorld(0.7), risk, 0, true), risk, 20);
  const last = frames.at(-1);
  assert.ok(Math.abs(last.level - risk.level) < 0.01);
  last.poses.forEach((p, i) => assert.ok(p.y > geo.cy + geo.R * 0.4, `canlı ${i} tabanda`));
  const tail = frames.slice(-120);
  for (let i = 0; i < SLOTS; i++) {
    const xs = tail.map((f) => f.poses[i].x);
    assert.ok(Math.max(...xs) - Math.min(...xs) < geo.R * 0.02, `canlı ${i} kıpırdamıyor`);
  }
});

test('boş yuva çizilmez; hareket azaltılınca hedefe hemen oturur', () => {
  const input = { targets: [swimTarget('main', 0, mainBehavior('happy', 12, false)), OFF_TARGET], geo, level: 0.7 };
  const w = stepWorld(emptyWorld(0.2), input, 0, true);
  assert.equal(w.level, 0.7);
  assert.equal(w.sims[1].on, false);
  assert.equal(w.poses.length, SLOTS);
  const risk = { ...input, targets: [swimTarget('main', 0, mainBehavior('calm', 21, true))] };
  const settled = stepWorld(w, risk, 0, true);
  assert.equal(settled.sims[0].rest, 1);
});

test('Günaydın balonları üst üste binmez, ana karakterin yüzünü kapatmaz, taşmaz, sıçramadan kayar', () => {
  const g = { cx: 125, cy: 125, R: 100, main: 100, fish: 50 };
  const spec = (i) => (i ? { on: true, w: 76, h: 20, lift: 30 } : { on: true, w: 108, h: 30, lift: 53 });
  const onFace = (w) => {
    const m = w.poses[0];
    return w.tags.slice(1).some((t) => {
      const ox = Math.min(t.x + 76, m.x + g.main * FACE_BOX.side) - Math.max(t.x, m.x - g.main * FACE_BOX.side);
      const oy = Math.min(t.y + 20, m.y + g.main * FACE_BOX.down) - Math.max(t.y, m.y - g.main * FACE_BOX.up);
      return ox > 2 && oy > 2;
    });
  };
  const overlap = (w) => {
    let worst = 0;
    for (let a = 0; a < SLOTS; a++)
      for (let b = a + 1; b < SLOTS; b++) {
        const A = w.tags[a];
        const B = w.tags[b];
        const ox = Math.min(A.x + spec(a).w, B.x + spec(b).w) - Math.max(A.x, B.x);
        const oy = Math.min(A.y + spec(a).h, B.y + spec(b).h) - Math.max(A.y, B.y);
        if (ox > 0 && oy > 0) worst = Math.max(worst, Math.min(ox, oy));
      }
    return worst;
  };
  for (const mood of ['joy', 'happy']) {
    const input = {
      targets: targets(mainBehavior(mood, 9, false), fishBehavior(mood, 9, false)),
      geo: g,
      level: waterLevel(0.3, true, false),
      tags: Array.from({ length: SLOTS }, (_, i) => spec(i)),
    };
    const start = stepWorld(emptyWorld(input.level), input, 0, true);
    assert.equal(overlap(start), 0, 'ilk açılışta ayrık');
    const frames = run(start, input, 40);
    // Yalnızca birbirinin yanından kayarken kısa bir an değebilirler: seyrek ve yarım saniyeden kısa
    const touch = frames.map((f) => overlap(f) > 2);
    const touching = touch.filter(Boolean).length;
    assert.ok(touching < frames.length * 0.02, `${mood}: ${touching} karede değiyor`);
    let streak = 0;
    let longest = 0;
    for (const t of touch) longest = Math.max(longest, (streak = t ? streak + 1 : 0));
    assert.ok(longest < 30, `${mood}: ${longest} kare üst üste değiyor`);
    const hidden = frames.filter(onFace).length;
    assert.ok(hidden < frames.length * 0.01, `${mood}: ${hidden} karede yüz kapalı`);
    for (let n = 0; n < frames.length; n++) {
      frames[n].tags.forEach((t, i) => {
        assert.ok(t.on);
        assert.ok(t.x >= g.cx - g.R * 1.2 - 1e-6 && t.x + spec(i).w <= g.cx + g.R * 1.2 + 1e-6, 'yanlardan taşmaz');
        assert.ok(t.y >= g.cy - g.R * 1.3 - 1e-6, 'yukarı taşmaz');
        const p = n ? frames[n - 1].tags[i] : start.tags[i];
        assert.ok(Math.hypot(t.x - p.x, t.y - p.y) <= 6.01, 'sıçramaz');
      });
    }
  }
  // Balonu olmayan canlıda balon yok; balon listesi verilmezse hiç yok
  const some = { targets: targets(mainBehavior('happy', 9, false)), geo: g, level: 0.7, tags: [spec(0)] };
  const w = stepWorld(emptyWorld(0.7), some, 0, true);
  assert.deepEqual(w.tags.map((t) => t.on), [true, false, false, false, false]);
  const none = stepWorld(emptyWorld(0.7), { ...some, tags: undefined }, 0, true);
  assert.ok(none.tags.every((t) => !t.on));
});

test('worklet yardımcıları kullanıldıkları worklet’ten önce tanımlı (yoksa derlenmiş uygulama açılışta çöker)', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/shared/aquarium.ts', import.meta.url), 'utf8');
  const lines = src.split('\n');
  const decl = new Map();
  lines.forEach((l, n) => {
    const m = /^(?:export )?(?:function|const) (\w+)/.exec(l);
    if (m) decl.set(m[1], n);
  });
  // Worklet: gövdesinde 'worklet' olan üst düzey işlev; gövdesi bir sonraki üst düzey kapanışa ("}") kadar
  lines.forEach((l, n) => {
    const m = /^(?:export )?function (\w+)/.exec(l);
    if (!m || !lines[n + 1]?.includes("'worklet'")) return;
    const end = lines.findIndex((x, i) => i > n && x === '}');
    const body = lines.slice(n + 1, end).join('\n');
    for (const [name, at] of decl) {
      if (name === m[1] || !new RegExp(`\\b${name}\\b`).test(body)) continue;
      assert.ok(at < n, `${m[1]} içinde kullanılan ${name} ondan sonra tanımlı`);
    }
  });
});
