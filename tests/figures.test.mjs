// Figür çarpanı, ilgi alanı sinerjisi, zincir onarımı ve 7 günlük toparlanma.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as E from '../src/shared/economy.ts';
import * as F from '../src/shared/figures.ts';
import { chestOf } from '../src/shared/game.ts';
import { lossEvents } from '../src/shared/loss.ts';
import { balanceOf, CATALOG, parseManifest, TAGS } from '../src/shared/market.ts';
import { figureRecords, parseSettings, placedList, repairs } from '../src/shared/settings.ts';

const add = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const START = E.ECONOMY_START;

test('ücretsiz kadro: iki kedi, beş farklı ilgi alanı; market figürleri kademeli', () => {
  assert.deepEqual(F.MAIN_CATS.map((c) => c.sex), ['erkek', 'kiz']);
  assert.equal(F.BASE_FIGURES.length, 5);
  assert.equal(new Set(F.BASE_FIGURES.map((f) => f.tag)).size, 5);
  for (const f of F.BASE_FIGURES) assert.ok(F.TAG_LABEL[f.tag] && TAGS.includes(f.tag) && /^f-[a-z]+$/.test(f.id));
  assert.deepEqual(Object.keys(F.TAG_LABEL).sort(), [...TAGS].sort());
  const worn = CATALOG.filter((x) => x.slot === 'character' || x.slot === 'companion');
  for (let i = 1; i < worn.length; i++) assert.ok(worn[i].mult > worn[i - 1].mult && worn[i].price > worn[i - 1].price);
  for (const x of worn) assert.ok(F.TAG_LABEL[x.tag] && x.mult >= 1 && x.mult <= 2);
  for (const x of CATALOG.filter((y) => !worn.includes(y))) assert.equal(x.mult, undefined);
});

test('çarpan: büyük olan geçer, sinerji görev başına bir kez', () => {
  const b = F.boostOf({ character: 'altin', companion: 'kivil', placed: ['f-boncuk', 'f-nota'] }, CATALOG);
  assert.equal(b.mult, 2);
  assert.deepEqual([...b.tags].sort(), ['kunduz', 'kus', 'tavsan']);
  assert.equal(F.taskBoost(b, ['kunduz']), 2.25); // hem karakter hem figür eşleşse de bir kez
  assert.equal(F.taskBoost(b, ['kunduz', null, 'tilki', 'kus']), 2 + 0.25 / 2);
  assert.equal(F.taskBoost(b, []), 2);
  assert.equal(F.boostOf(F.NO_FIGURES, CATALOG).mult, 1);
});

test('zincir × figür en çok 3x; gün bonusu, kıvılcım ve sandık büyümez', () => {
  const d = { status: 'full', done: 4, earnedPoints: 9, targetPoints: 9 };
  const plain = E.dayIncome(START, d, 10, false);
  const rich = E.dayIncome(START, { ...d, boost: 2.25 }, 10, false);
  assert.equal(rich.tasks, Math.round(13 * 3));
  assert.deepEqual([rich.bonus, rich.spark], [plain.bonus, plain.spark]);
  assert.equal(E.dayIncome(START, { ...d, boost: 1.5 }, 0, false).tasks, Math.round(13 * 1.5));
});

test('çalışma: 15 dakikada 1, günde en çok 4; eşleşen dakika kadar sinerji', () => {
  const b = { mult: 1, tags: new Set(['kus']) };
  assert.deepEqual(F.studyOf(b, []), { units: 0, boost: 1 });
  assert.deepEqual(F.studyOf(b, [{ minutes: 30, tag: 'kus' }, { minutes: 30, tag: null }]), { units: 4, boost: 1.125 });
  assert.equal(F.studyOf(b, [{ minutes: 900, tag: 'kus' }]).units, 4);
  assert.equal(F.studyOf(b, [{ minutes: 14, tag: 'kus' }]).units, 0);
});

test('figür geçmişi: bugünkü değişiklik geçmiş kazancı değiştirmez, kayıptan önceki kayıt geçmez', () => {
  const rec = { '2026-12-05': 'gece||', '2026-12-09': '|aycik|f-nota' };
  assert.equal(F.figuresOn(rec, '2026-12-04', []).character, '');
  assert.equal(F.figuresOn(rec, '2026-12-08', []).character, 'gece');
  assert.deepEqual(F.figuresOn(rec, '2026-12-20', []), { character: '', companion: 'aycik', placed: ['f-nota'] });
  assert.deepEqual(F.figuresOn(rec, '2026-12-12', ['2026-12-10']), F.NO_FIGURES);
  assert.equal(F.figuresOn(rec, '2026-12-10', ['2026-12-10']).companion, 'aycik'); // kırılma gününün kendisi
  const f = { character: 'kar', companion: '', placed: ['f-zipir', 'f-bilge'] };
  assert.deepEqual(F.parseFigures(F.figuresText(f)), { ...f, placed: ['f-bilge', 'f-zipir'] });
});

test('kayıtlar doğrulanır; onarım bedeli bakiyeden düşer', () => {
  const at = '2026-12-10T10:00:00Z';
  const s = parseSettings({
    'repair:2026-12-09': { v: 44, at }, 'repair:dün': { v: 1, at }, 'repair:2026-12-08': { v: -4, at },
    'place:f-nota': { v: true, at }, 'place:../x': { v: true, at }, 'place:f-bilge': { v: 'evet', at },
    'fig:2026-12-10': { v: 'gece|aycik|f-nota.f-bilge', at }, 'fig:2026-12-11': { v: '<script>', at },
    'equip:cat': { v: 'koz', at }, 'timer:last': { v: 37, at },
  });
  assert.deepEqual(Object.keys(s).sort(), ['equip:cat', 'fig:2026-12-10', 'place:f-nota', 'repair:2026-12-09', 'timer:last']);
  assert.deepEqual(repairs(s), { '2026-12-09': 44 });
  assert.deepEqual(placedList(s).map((p) => p.id), ['f-nota']);
  assert.deepEqual(F.parseFigures(figureRecords(s)['2026-12-10']).placed, ['f-nota', 'f-bilge']);
  assert.equal(balanceOf(100, { atki: 40 }, 44), 16);
  assert.equal(parseSettings({ 'timer:last': { v: 0, at } })['timer:last'], undefined);
});

test('onarım bedeli: seriyle artar, gün geçtikçe düşer, kimseyi kilitlemez', () => {
  const day = (n) => add(START, n);
  assert.equal(F.repairCost(day(0), 1, day(1)), 32);
  assert.equal(F.repairCost(day(0), 15, day(1)), 60);
  assert.equal(F.repairCost(day(0), 400, day(1)), 60);
  let last = 999;
  for (let n = 1; n < 40; n++) {
    const c = F.repairCost(day(0), 15, day(n));
    assert.ok(c <= last && c >= F.REPAIR_MIN);
    last = c;
  }
  assert.equal(last, F.REPAIR_MIN);
  assert.equal(F.chainState(undefined, []), 'saglam');
  assert.equal(F.chainState('a', []), 'kirik');
  assert.equal(F.chainState('b', ['a']), 'kirik');
  assert.equal(F.chainState('a', ['a']), 'onarildi');
});

test('7 günlük toparlanma: bakiye sıfırken bile ilk sağlam günlerde onarılır', () => {
  for (const [done, points] of [[4, 9], [3, 5], [1, 2]]) {
    const days = {};
    for (let i = 0; i < 30; i++) days[add(START, i)] = { status: 'full', done, earnedPoints: points, targetPoints: points };
    const loss = add(START, 30);
    days[loss] = { status: 'broken', done: 0, earnedPoints: 0, targetPoints: points };
    assert.deepEqual(lossEvents(days, add(loss, 1)).at(-1), { day: loss, streak: 30 });
    const before = E.economyOf(days, loss, days[loss]).minted;
    let fixed = 0;
    let balance = 0;
    for (let n = 1; n <= 7; n++) {
      const d = add(loss, n);
      const live = { status: 'full', done, earnedPoints: points, targetPoints: points };
      balance = E.economyOf(days, d, live).minted - before + Array.from({ length: n }, (_, k) => chestOf(add(loss, k + 1)).coins).reduce((a, b) => a + b, 0);
      if (!fixed && balance >= F.repairCost(loss, 30, d)) fixed = n;
      days[d] = live;
    }
    assert.ok(fixed >= 1 && fixed <= 3, `${done} görev: ${fixed}. gün`);
    const e = E.economyOf(days, add(loss, 8), { status: 'in_progress', done: 0, earnedPoints: 0, targetPoints: points });
    assert.ok(e.multiplier >= 1.5, 'yedi günde çarpan geri gelir');
  }
});

test('kendi karakterin: çarpan ve ilgi alanı; ayrılmış kimlik kullanılamaz', () => {
  const list = parseManifest({ characters: [
    { id: 'ejder', name: 'Ejder', image: 'e.png', price: 900, multiplier: 1.8, interest: 'kus' },
    { id: 'balik', name: 'Balık', image: 'b.png', price: 300, multiplier: 9, interest: 'uzay' },
    { id: 'f-nota', name: 'Sahte', image: 'x.png' },
  ] });
  assert.deepEqual(list.map((x) => [x.id, x.mult, x.tag]), [['ejder', 1.8, 'kus'], ['balik', 1.25, undefined]]);
});
