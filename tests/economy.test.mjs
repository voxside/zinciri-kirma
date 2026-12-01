// Halka ekonomisi: kazanç kuralları + bir yıllık simülasyonla para politikası sınırları.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as E from '../src/shared/economy.ts';
import { chestOf, SMALL_CHESTS_FROM } from '../src/shared/game.ts';
import * as M from '../src/shared/market.ts';
import { parseSettings, purchases, equippedItems } from '../src/shared/settings.ts';

const add = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const START = E.ECONOMY_START;
const day = (status, done = 4, points = 9) => ({ status, done, earnedPoints: points, targetPoints: Math.max(points, 1) });
const plain = (d, o, m = 0, back = false) => E.dayIncome(d, o, m, back).total - E.dayIncome(d, o, m, back).spark;

test('taban + zorluk + gün bonusu; çarpan 1,5x tavanında durur', () => {
  assert.equal(plain(START, day('in_progress', 1, 3)), 4);
  assert.equal(plain(START, day('full', 4, 9)), 23);
  assert.equal(E.multiplierOf(0), 1);
  assert.equal(E.multiplierOf(10), 1.5);
  assert.equal(E.multiplierOf(400), 1.5);
  assert.equal(plain(START, day('full', 4, 9), 10), 20 + 15);
});

test('sandık ve ekonomi aynı gün başlar', () => assert.equal(SMALL_CHESTS_FROM, E.ECONOMY_START));

test('azalan getiri: çok sayıda kolay görev sistemi kırmaz', () => {
  const real = plain(START, day('full', 6, 14), 10);
  const spam = plain(START, day('full', 60, 60), 10);
  assert.ok(spam <= real * 1.25, `${spam} / ${real}`);
  assert.equal(plain(START, day('full', 60, 60), 10), plain(START, day('full', 600, 600), 10));
  // Neredeyse boş günü kapatmak bonusun tamamını vermez
  assert.ok(plain(START, day('full', 1, 1)) < plain(START, day('full', 4, 9)) / 4);
});

test('kıvılcım: nadir, küçük, güne sabit', () => {
  let n = 0;
  let sum = 0;
  for (let i = 0; i < 2000; i++)
    for (let k = 1; k <= E.TASK_CAP; k++) {
      const s = E.sparkOf(add(START, i), k, 10);
      if (s) n++;
      sum += s;
      assert.ok(s === 0 || (s >= 3 && s <= 6));
      assert.equal(s, E.sparkOf(add(START, i), k, 10));
    }
  assert.ok(n / (2000 * E.TASK_CAP) > 0.07 && n / (2000 * E.TASK_CAP) < 0.13);
  assert.ok(sum / 2000 < 35 * 0.12, 'gelirin küçük payı');
  assert.equal(E.sparkOf(START, E.TASK_CAP + 1, 10), 0);
});

test('zincir kırılınca güç yarıya iner, dönüş bonusu bir kez verilir', () => {
  const days = {};
  for (let i = 0; i < 12; i++) days[add(START, i)] = day('full');
  days[add(START, 12)] = day('broken', 1, 2);
  const t = add(START, 13);
  const e = E.economyOf(days, t, day('in_progress', 0, 0));
  assert.deepEqual([e.momentum, e.multiplier, e.comeback, e.today.comeback], [5, 1.25, true, 0]);
  assert.equal(E.economyOf(days, t, day('full')).today.comeback, E.COMEBACK);
  days[t] = day('full');
  assert.equal(E.economyOf(days, add(t, 1), day('full')).today.comeback, 0);
  // Kır-düzelt döngüsü düzenli oynamaktan kârlı değil
  const total = (f) => {
    const d = {};
    for (let i = 0; i < 60; i++) d[add(START, i)] = f(i);
    return E.economyOf(d, add(START, 60), day('in_progress', 0, 0)).minted;
  };
  assert.ok(total((i) => (i % 2 ? day('full') : day('broken', 3, 7))) < total(() => day('full')) * 0.8);
});

test('görevsiz gün nötr; işaret kaldırılınca Halka geri gider; eski günler eski kuralla', () => {
  const days = { [START]: day('full'), [add(START, 1)]: { status: 'broken', done: 0, earnedPoints: 0, targetPoints: 0 } };
  assert.equal(E.economyOf(days, add(START, 2), day('in_progress', 0, 0)).momentum, 1);
  const a = E.economyOf(days, add(START, 2), day('in_progress', 2, 4)).minted;
  const b = E.economyOf(days, add(START, 2), day('in_progress', 1, 2)).minted;
  assert.ok(a > b);
  const old = { [add(START, -2)]: day('full', 4, 8), [add(START, -1)]: day('saved', 1, 3) };
  assert.equal(E.economyOf(old, add(START, -1), day('in_progress', 0, 0)).minted, 13);
  assert.equal(E.economyOf(old, START, day('in_progress', 0, 0)).minted, 18); // 13 + 5,5
});

test('hedefe yakınlık: kaç görev kaldığı bekleyen görevlerden hesaplanır', () => {
  const live = day('in_progress', 2, 4);
  const e = { momentum: 0, comeback: false };
  assert.equal(E.tasksToGo(0, [2], START, live, e, true), 0);
  assert.equal(E.tasksToGo(3, [2, 2], START, live, e, true), 1);
  assert.equal(E.tasksToGo(10, [2, 2], START, live, e, true), 2); // ikinci görev günü kapatır
  assert.ok(E.tasksToGo(40, [2], START, live, e, false) > 1);
});

// ── Para politikası ────────────────────────────────────────────────────────
function year(full, done, points) {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const days = {};
  const shop = M.CATALOG.filter((x) => !x.daily && !x.series);
  const when = {};
  const income = [];
  let chest = 0;
  let spent = 0;
  let last = 0;
  for (let i = 0; i < 365; i++) {
    const d = add(START, i);
    const ok = rnd() < full;
    const live = ok ? day('full', done, points) : { ...day('broken', Math.floor(done * rnd()), 0), targetPoints: points };
    const e = E.economyOf(days, d, live);
    if (ok) chest += chestOf(d).coins;
    income.push(e.minted + chest - last);
    last = e.minted + chest;
    days[d] = live;
    while (shop.length && last - spent >= shop[0].price) {
      spent += shop[0].price;
      when[shop.shift().id] = i + 1;
    }
  }
  return { income, when, chest, last, left: shop.length };
}
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;

test('simülasyon: erken ilk ürün, aylar süren katalog, enflasyon yok', () => {
  const steady = year(0.9, 4, 9);
  const ids = M.CATALOG.filter((x) => !x.daily && !x.series).map((x) => x.id);
  assert.ok(steady.when[ids[0]] <= 3, 'ilk ürün birkaç günde');
  assert.ok(steady.when[ids[3]] <= 16, 'dört ürün iki haftada');
  assert.ok(steady.when[ids.at(-1)] > 90 && steady.when[ids.at(-1)] < 200, `katalog ${steady.when[ids.at(-1)]} gün`);
  assert.ok(avg(steady.income.slice(-60)) < avg(steady.income.slice(20, 80)) * 1.25, 'gelir zamanla şişmez');
  assert.ok(steady.chest < steady.last * 0.3, 'gelirin çoğu şanstan değil düzenden');
  const light = year(0.35, 3, 6);
  assert.ok(light.when[ids[0]] <= 14, 'hafif kullanan da başlayabilir');
  assert.ok(avg(steady.income) > avg(light.income) * 2, 'düzen ödüllenir');
  assert.ok(avg(year(1, 40, 40).income) < avg(year(0.95, 8, 20).income) * 1.15, 'sömürü kazandırmaz');
});

// ── Market ─────────────────────────────────────────────────────────────────
test('katalog: kimlikler tekil, fiyatlar artan eğride, hepsi kayda yazılabilir', () => {
  assert.equal(new Set(M.CATALOG.map((x) => x.id)).size, M.CATALOG.length);
  const p = M.CATALOG.filter((x) => !x.series).map((x) => x.price);
  for (let i = 1; i < p.length; i++) assert.ok(p[i] > p[i - 1] && (i < 2 || p[i] / p[i - 1] < 1.6), `${p[i - 1]} → ${p[i]}`);
  for (const x of M.CATALOG) {
    const k = `buy:${M.buyKey(x, {}, '2026-12-10')}`;
    const s = parseSettings({ [k]: { v: x.price, at: '2026-12-10T10:00:00Z' }, [`equip:${x.slot}`]: { v: x.id, at: '2026-12-10T10:00:00Z' } });
    assert.ok(s[k] && s[`equip:${x.slot}`], k);
  }
});

test('cüzdan: alınan düşer, geri alınan iade olur, bakiye eksiye inmez', () => {
  assert.equal(M.balanceOf(100, { atki: 40 }), 60);
  assert.equal(M.balanceOf(100, { atki: 0 }), 100);
  assert.equal(M.balanceOf(30, { atki: 40 }), 0);
  const item = (id) => M.CATALOG.find((x) => x.id === id);
  const offer = (id, coins, p = {}, streak = 0, count = 0) => M.offerOf(item(id), coins, p, '2026-12-10', streak, count);
  assert.equal(offer('atki', 40), 'ready');
  assert.equal(offer('atki', 32), 'near');
  assert.equal(offer('atki', 31), 'far');
  assert.equal(offer('atki', 0, { atki: 40 }), 'owned');
  assert.equal(offer('aycik', 5000, {}, 6), 'locked');
  assert.equal(offer('aycik', 5000, {}, 7), 'ready');
  // Günlük ürün ertesi gün biter; prestij her seferinde pahalanır
  const glow = item('parilti');
  const bought = { [M.buyKey(glow, {}, '2026-12-10')]: 15 };
  assert.ok(M.owns(bought, glow, '2026-12-10') && !M.owns(bought, glow, '2026-12-11'));
  const star = item('prestij');
  const one = { [M.buyKey(star, {}, '2026-12-10')]: 400 };
  assert.deepEqual([M.seriesCount(one, 'prestij'), M.priceOf(star, one), M.buyKey(star, one, 'x')], [1, 800, 'prestij@2']);
});

test('takılı ürün yalnızca sahipse geçerli; kayıt gidiş dönüşü bozulmaz', () => {
  const at = '2026-12-10T10:00:00Z';
  const s = parseSettings({ 'buy:gece': { v: 120, at }, 'buy:kar': { v: 0, at }, 'equip:character': { v: 'gece', at }, 'equip:accessory': { v: 'tac', at }, 'buy:../x': { v: 1, at }, 'buy:atki': { v: -5, at }, 'buy:seker': { v: '60', at } });
  assert.deepEqual(purchases(s), { gece: 120, kar: 0 });
  const l = M.loadoutOf(equippedItems(s), purchases(s), M.CATALOG, '2026-12-10');
  assert.deepEqual([l.character?.id, l.accessory], ['gece', undefined]);
});

test('karakter listesi: bozuk ve tehlikeli kayıtlar atılır, eksik fiyat eğriden gelir', () => {
  const list = M.parseManifest({
    characters: [
      { id: 'ejder', name: ' Ejder ', image: 'ejder.png', moods: { joy: 'ejder-sevinc.webp', sad: '../x.png' } },
      { id: 'balik', name: 'Balık', image: 'balik.png', kind: 'companion', price: 90, need: { streak: 5 } },
      { id: 'kedi', name: 'K', image: 'https://kotu.test/a.png' },
      { id: 'atki', name: 'Katalogda var', image: 'a.png' },
      { id: 'Bü yük', name: 'x', image: 'a.png' },
      { id: 'ejder', name: 'tekrar', image: 'b.png' },
      null,
    ],
  });
  assert.deepEqual(list.map((x) => [x.id, x.name, x.slot, x.price]), [['ejder', 'Ejder', 'character', 100], ['balik', 'Balık', 'companion', 90]]);
  assert.deepEqual(list[0].art, { base: '/characters/ejder.png', joy: '/characters/ejder-sevinc.webp' });
  for (const bad of [null, [], {}, { characters: 'x' }, '<html>']) assert.deepEqual(M.parseManifest(bad), []);
});
