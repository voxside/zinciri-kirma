// Fuzuli: Alınacaklar'ın içindeki "şart değil ama gözüm kaldı" listesi. Ayrı kayıt türü yok, yalnızca işaret.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FUZULI_REF, FUZULI_SUBTITLE, isFuzuli, moveToFuzuli, newFuzuli, splitShopping } from '../src/shared/fuzuli.ts';
import { computeDay } from '../src/shared/day-plan.ts';

test('hızlı eklenen Fuzuli öğesi alınacaktır, güne planlanmaz (günün hedefine eklenmez)', () => {
  const x = newFuzuli('  Yeni kulaklık ');
  assert.deepEqual(x, { category: 'shopping', title: 'Yeni kulaklık', planDate: null, sourceRef: FUZULI_REF });
  assert.equal(isFuzuli(x), true);
  assert.equal(FUZULI_SUBTITLE, 'Şart değil ama gözüm kaldı');
});

test('tek dokunuşla taşıma yalnızca işareti değiştirir', () => {
  assert.deepEqual(moveToFuzuli(true), { sourceRef: 'fuzuli' });
  assert.deepEqual(moveToFuzuli(false), { sourceRef: undefined });
  const item = { id: 'a', title: 'Süt', sourceRef: undefined };
  const moved = { ...item, ...moveToFuzuli(true) };
  assert.equal(isFuzuli(moved), true);
  assert.equal(isFuzuli({ ...moved, ...moveToFuzuli(false) }), false);
  // Ders ve proje işaretleri Fuzuli sayılmaz
  assert.equal(isFuzuli({ sourceRef: 'class:1' }), false);
  assert.equal(isFuzuli({ sourceRef: null }), false);
});

test('Alınacaklar ekranı gerekli olanlarla Fuzuli’yi sırasını bozmadan ayırır', () => {
  const list = [{ id: 1 }, { id: 2, sourceRef: 'fuzuli' }, { id: 3, sourceRef: null }, { id: 4, sourceRef: 'fuzuli' }];
  const { needed, fuzuli } = splitShopping(list);
  assert.deepEqual(needed.map((x) => x.id), [1, 3]);
  assert.deepEqual(fuzuli.map((x) => x.id), [2, 4]);
});

test('puan kuralı değişmez: Fuzuli öğesi de sıradan bir alınacak gibi sayılır', () => {
  const base = { category: 'shopping', priority: 'medium', energyRequired: 'medium', status: 'pending', isMinimum: false, planDate: '2026-12-06' };
  const plain = computeDay([base], false);
  const wish = computeDay([{ ...base, sourceRef: 'fuzuli' }], false);
  assert.deepEqual(wish, plain);
});
