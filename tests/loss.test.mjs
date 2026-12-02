// Tam sıfırlama: bir gün kırılınca seviye, Halka, figür ve seri baştan başlar; eşitleme eskiyi geri getiremez.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { counts, inventoryOf, lifeKey, lossEvents, nextDay, resetPoints, RESET_START, spentSince } from '../src/shared/loss.ts';
import { CATALOG } from '../src/shared/market.ts';
import { mergeSettings, parseSettings, resetMarks } from '../src/shared/settings.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '@/lib/date') return { url: `data:text/javascript,${encodeURIComponent("export const dayStamp = (d) => `${d}T00:00:00.000Z`;")}`, shortCircuit: true };
    if (spec.startsWith('@/')) return next(pathToFileURL(path.join(root, 'src', `${spec.slice(2)}.ts`)).href, ctx);
    return next(spec, ctx);
  },
});
const { gameState, resetsOf, todayBaseline } = await import('../src/lib/game-state.ts');
const { computeStreak } = await import('../src/shared/day-plan.ts');

const add = (n, from = RESET_START) => new Date(Date.parse(`${from}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const day = (status, earned = status === 'full' ? 8 : 0, target = 8) => ({ status, targetPoints: target, earnedPoints: earned, snapshot: { done: Array.from({ length: Math.ceil(earned / 3) }, () => ({ title: 'x' })), missed: [] } });
const D = (list, from = RESET_START) => Object.fromEntries(list.map((x, i) => [add(i, from), typeof x === 'string' ? day(x) : x]));
const LIVE = { status: 'in_progress', earnedPoints: 0, targetPoints: 8 };
const at = (d, h = 12) => `${d}T${String(h).padStart(2, '0')}:00:00.000Z`;
const state = (chainDays, today, entries = {}, progress = LIVE, done = []) => gameState({ chainDays, today, progress, done, entries: parseSettings(entries), items: CATALOG, interests: [], sessions: [] });
const MANY = { 'buy:gece': { v: 10, at: at(add(-1)) }, 'buy:kivil': { v: 5, at: at(add(-1)) }, 'equip:character': { v: 'gece', at: at(add(-1)) }, 'place:f-nota': { v: true, at: at(add(-1)) } };

test('tek kırık gün yeter; zincir zaten kırıkken kazanılan emek de sıfırlanır', () => {
  const days = (list, n) => lossEvents(D(list, add(-2)), add(n)).map((e) => e.day);
  assert.deepEqual(days(['full', 'full', 'broken'], 1), [RESET_START]);
  // Ekran görüntüsündeki durum: dün kırık, bugün yarım — eski kural burada boş dönüyordu
  assert.deepEqual(days(['full', 'broken', { ...day('broken'), earnedPoints: 3 }], 1), [RESET_START]);
  assert.deepEqual(days(['full', 'broken', 'broken'], 1), [RESET_START]); // önceki emek hâlâ duruyor
  assert.deepEqual(days(['full', 'full', 'broken'], 0), []); // bugün henüz kapanmadı
  assert.deepEqual(days(['full', 'full', day('broken', 0, 0)], 1), []); // görevsiz gün nötr
});

test('iki hafta girilmezse bir kez; her gün uğraşıp kıran her gün sıfırlanır', () => {
  const gap = D(['full', 'broken', ...Array(13).fill(day('broken', 0, 0))], add(-1));
  assert.equal(lossEvents(gap, add(14)).length, 1);
  const empty = D(['full', 'broken', 'broken', 'broken'], add(-1));
  assert.equal(lossEvents(empty, add(5)).length, 1);
  const tries = D(['full', day('broken', 2), day('broken', 2)], add(-1));
  assert.equal(lossEvents(tries, add(5)).length, 2);
});

for (const [name, gap] of [['1 gün', 1], ['14 gün', 14]]) {
  test(`${name} sonra: Sv 1, 0 TP, 0 Halka, figür yok, seri 0`, () => {
    const past = D(Array(10).fill('full'), add(-10));
    const before = state(past, add(0), MANY);
    assert.ok(before.level >= 5 && before.coins > 60 && Object.keys(before.inventory).length === 2 && before.placed.length === 1);
    const days = { ...past, ...D([day('broken', 3), ...Array(gap - 1).fill(day('broken', 0, 0))]) };
    const today = add(gap);
    const g = state(days, today, MANY);
    assert.deepEqual([g.level, g.into, g.xp, g.coins, g.minted], [1, 0, 0, 0, 0]);
    assert.deepEqual([g.inventory, g.placed, g.figure.mult, g.economy.multiplier, g.chests], [{}, [], 1, 1, []]);
    assert.equal(g.chain, 'kirik');
    assert.deepEqual(Object.keys(g.before.inventory).sort(), ['gece', 'kivil'], 'animasyon için kırılma anı sahnesi');
    assert.equal(computeStreak((d) => (counts(d, g.cut) ? days[d]?.status : undefined), today, 'in_progress'), 0);
    // Sıfırdan ilerleme
    const work = state(days, today, MANY, { ...LIVE, status: 'full', earnedPoints: 8 }, ['a', 'b', 'c']);
    assert.ok(work.xp === 130 && work.coins > 0 && work.coins < 60);
  });
}

test('eşitleme eskiyi geri getiremez: eski satın alma ve ayar kayıtları birleşse de sonuç aynı', () => {
  const days = { ...D(Array(5).fill('full'), add(-5)), ...D(['broken']) };
  const cloud = { ...MANY, 'buy:tac': { v: 20, at: at(add(0), 23) }, 'repair:2026-11-01': { v: 5, at: at(add(-3)) }, 'chest:2026-11-30': { v: true, at: at(add(0)) } };
  const merged = mergeSettings({}, cloud);
  const g = state(days, add(1), merged);
  assert.deepEqual([g.level, g.coins, g.inventory], [1, 0, {}]);
  // Sıfırlamadan sonra alınan kalır
  const after = state(days, add(2), { ...merged, [`buy:${lifeKey('atki', g.loss)}`]: { v: 4, at: at(add(1), 9) } });
  assert.deepEqual(after.inventory, { atki: 4 });
});

test('Zaman Testi işareti: gerçek güne yazılır, bugünün emeği de sıfırlanır, sonrası sayılır, geri alınabilir', () => {
  const today = add(0);
  const past = D(Array(6).fill('full'), add(-6));
  const progress = { ...LIVE, earnedPoints: 5 };
  const done = ['a', 'b'];
  const base = todayBaseline({ today, progress, done, items: CATALOG, interests: [], sessions: [] });
  const mark = { [`reset:${today}`]: { v: `${base.xp}|${base.coins}`, at: at(today, 15) } };
  const g = state(past, today, { ...MANY, ...mark }, progress, done);
  assert.deepEqual([g.level, g.xp, g.coins, g.inventory, g.cut.source], [1, 0, 0, {}, 'test']);
  const more = state(past, today, { ...MANY, ...mark }, { ...progress, earnedPoints: 8 }, ['a', 'b', 'c']);
  assert.equal(more.xp, 30);
  assert.ok(more.coins > 0);
  // İşaret günü kapanınca işaretten sonraki emek kalır (ertesi gün sıfırlanmaz), seri de o günden başlar
  const closed = { ...past, [today]: day('full') };
  const next = state(closed, add(1), { ...MANY, ...mark });
  assert.equal(next.xp, 8 * 10 + 50 - base.xp); // kapanan tam gün (+50 bonus) eksi işaretten önceki kazanç
  assert.ok(next.coins > 0);
  assert.deepEqual([g.repairCost, next.repairCost], [20, 15], 'onarım bedeli kırık günle aynı takvimle düşer');
  assert.equal(computeStreak((d) => (counts(d, next.cut) ? closed[d]?.status : undefined), add(1), 'in_progress'), 1);
  // Buluttaki eski kopya işareti ezemez; geri alma yeni damgayla kazanır
  const old = { ...MANY };
  assert.equal(resetMarks(parseSettings(mergeSettings({ ...MANY, ...mark }, old))).length, 1);
  const undone = mergeSettings(mark, { [`reset:${today}`]: { v: '', at: at(today, 16) } });
  assert.equal(resetMarks(parseSettings(undone)).length, 0);
  assert.ok(state(past, today, { ...MANY, ...undone }, progress, done).level > 1);
});

test('bu testin işareti, düşecek figürleri kesmez', () => {
  const days = { ...D(Array(5).fill('full'), add(-5)), ...D(['broken']) };
  const entries = parseSettings({ ...MANY, [`reset:${add(0)}`]: { v: '0|0', at: at(add(0), 13) } });
  const g = gameState({ chainDays: days, today: add(1), progress: LIVE, done: [], entries, items: CATALOG, interests: [], sessions: [], testStart: at(add(0), 12) });
  assert.deepEqual([g.coins, g.inventory, Object.keys(g.before.inventory).sort()], [0, {}, ['gece', 'kivil']]);
});

test('simülasyonda işaret varken de kırık gün sıfırlamayı sürdürür; noktalar sıralı', () => {
  const marks = [{ day: '2026-12-02', at: at('2026-12-02', 15), xp: 0, coins: 0 }];
  const p = resetPoints([{ day: '2026-12-02', streak: 3 }], marks, (d) => Date.parse(`${nextDay(d)}T00:00:00Z`));
  assert.deepEqual(p.map((x) => [x.id, x.source]), [['test-2026-12-02', 'test'], ['2026-12-02', 'gun']]);
  assert.equal(resetsOf(D(['full'], add(-1)), add(0), {}).length, 0);
});

test('kayıtlar doğrulanır; harcama yalnızca sıfırlamadan sonra sayılır', () => {
  const t = at('2026-12-02');
  const s = parseSettings({ 'reset:2026-12-02': { v: '50|12', at: t }, 'reset:2026-12-03': { v: '', at: t }, 'reset:dün': { v: '1|1', at: t }, 'reset:2026-12-04': { v: '<x>', at: t }, 'repair:test-2026-12-02': { v: 20, at: t }, 'repair:x-2026-12-02': { v: 20, at: t } });
  assert.deepEqual(Object.keys(s).sort(), ['repair:test-2026-12-02', 'reset:2026-12-02', 'reset:2026-12-03']);
  const list = [{ key: 'atki', price: 40, at: 10 }, { key: 'atki~2026-12-09', price: 40, at: 30 }, { key: 'kivil', price: 0, at: 40 }];
  assert.equal(spentSince(list, 20), 40);
  assert.equal(spentSince(list), 80);
  assert.deepEqual(inventoryOf(list, 20), { atki: 40 });
  assert.deepEqual(inventoryOf(list, undefined, 20), { atki: 40 });
  assert.equal(lifeKey('atki', 'test-2026-12-09'), 'atki~2026-12-09');
  assert.equal(lifeKey('atki', undefined), 'atki');
});
