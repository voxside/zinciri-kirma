// Zincir kırılınca: envanter boşalır, bakiye değişmez, her cihaz aynı sonucu görür.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { inventoryOf, lifeKey, LOSS_START, lossDays, plainKey } from '../src/shared/loss.ts';
import { balanceOf, buyKey, CATALOG, loadoutOf, ownedCount, priceOf } from '../src/shared/market.ts';
import { equippedItems, mergeSettings, parseSettings, purchaseList, purchases, seenLosses } from '../src/shared/settings.ts';

const add = (n) => new Date(Date.parse(`${LOSS_START}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const D = (list) => Object.fromEntries(list.map((s, i) => [add(i), { status: s === 'boş' ? 'broken' : s, targetPoints: s === 'boş' ? 0 : 8 }]));
const item = (id) => CATALOG.find((x) => x.id === id);

test('kayıp yalnızca gerçek bir zincir kırılınca olur', () => {
  assert.deepEqual(lossDays(D(['broken', 'broken']), add(9)), []); // kırılacak zincir yok
  assert.deepEqual(lossDays(D(['full', 'broken', 'broken', 'broken']), add(9)), [add(1)]); // bir kez
  assert.deepEqual(lossDays(D(['full', 'saved', 'frozen', 'broken', 'full', 'broken']), add(9)), [add(3), add(5)]);
  assert.deepEqual(lossDays(D(['full', 'boş', 'full', 'broken']), add(9)), [add(3)]); // görevsiz gün nötr
  assert.deepEqual(lossDays(D(['full', 'broken']), add(1)), []); // bugün henüz kapanmadı
  const old = { '2026-11-01': { status: 'full', targetPoints: 8 }, '2026-11-02': { status: 'broken', targetPoints: 8 } };
  assert.deepEqual(lossDays(old, add(9)), []); // kural öncesi kırılmalar sayılmaz
});

test('envanter boşalır, bakiye aynen kalır; aynı ürün yeniden ücretle alınır', () => {
  const minted = 300;
  const at = (d) => `${d}T12:00:00.000Z`;
  let s = parseSettings({ 'buy:atki': { v: 40, at: at(add(0)) }, 'buy:gece': { v: 120, at: at(add(1)) }, 'equip:character': { v: 'gece', at: at(add(1)) } });
  const list = () => purchaseList(s).map((p) => ({ key: p.key, price: p.price, day: p.at.slice(0, 10) }));
  const loss = add(1);
  const before = balanceOf(minted, purchases(s));
  assert.equal(before, 140);
  assert.equal(ownedCount(inventoryOf(list(), undefined), CATALOG), 2);

  const inv = inventoryOf(list(), loss);
  assert.deepEqual(inv, {});
  assert.equal(balanceOf(minted, purchases(s)), before, 'bakiye korunur');
  assert.deepEqual(loadoutOf(equippedItems(s), inv, CATALOG, add(2)), {}, 'yalnızca Kor kalır');
  assert.deepEqual(inventoryOf(list(), undefined, loss), { atki: 40, gece: 120 }, 'kayıp anındaki envanter');

  // Yeniden alım eski ödemenin üstüne yazmaz
  const key = lifeKey(buyKey(item('atki'), inv, add(2)), loss);
  assert.equal(key, `atki~${loss}`);
  s = parseSettings({ ...s, [`buy:${key}`]: { v: 40, at: at(add(2)) } });
  assert.equal(balanceOf(minted, purchases(s)), 100);
  assert.deepEqual(inventoryOf(list(), loss), { atki: 40 });
  assert.equal(plainKey(key), 'atki');
});

test('prestij ve günlük ürün de sıfırlanır; ikinci kayıp yalnızca sonrakileri düşürür', () => {
  const list = [
    { key: 'prestij@1', price: 400, day: add(0) },
    { key: 'prestij@2', price: 800, day: add(0) },
    { key: `prestij@1~${add(1)}`, price: 400, day: add(3) },
    { key: `kivil~${add(1)}`, price: 85, day: add(4) },
  ];
  const inv = inventoryOf(list, add(1));
  assert.deepEqual(inv, { 'prestij@1': 400, kivil: 85 });
  assert.equal(priceOf(item('prestij'), inv), 800);
  assert.deepEqual(inventoryOf(list, add(4)), {});
});

test('cihazlar: birleşince aynı sonuç; gün sonradan kurtulursa envanter geri gelir', () => {
  const a = { 'buy:kivil': { v: 85, at: `${add(0)}T10:00:00.000Z` } };
  const b = { [`loss:${add(1)}`]: { v: true, at: `${add(2)}T08:00:00.000Z` }, 'equip:companion': { v: '', at: `${add(2)}T08:00:00.000Z` } };
  const m = parseSettings(mergeSettings(a, b));
  assert.deepEqual(m, parseSettings(mergeSettings(b, a)));
  assert.deepEqual(seenLosses(m), [add(1)]);
  const list = purchaseList(m).map((p) => ({ key: p.key, price: p.price, day: p.at.slice(0, 10) }));
  assert.deepEqual(inventoryOf(list, lossDays(D(['full', 'broken']), add(3)).at(-1)), {});
  assert.deepEqual(inventoryOf(list, lossDays(D(['full', 'full']), add(3)).at(-1)), { kivil: 85 });
});

test('kayıt anahtarı doğrulanır', () => {
  const at = `${add(0)}T10:00:00.000Z`;
  const s = parseSettings({ 'buy:atki~2026-12-09': { v: 40, at }, 'buy:prestij@2~2026-12-09': { v: 800, at }, 'buy:atki~dün': { v: 1, at }, 'loss:dün': { v: true, at }, 'loss:2026-12-09': { v: 1, at } });
  assert.deepEqual(Object.keys(s), ['buy:atki~2026-12-09', 'buy:prestij@2~2026-12-09']);
});
