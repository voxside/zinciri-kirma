import assert from 'node:assert/strict';
import { test } from 'node:test';

import { assignPets, needsHelp, petMood, petNote, speciesFor, todayShare } from '../src/shared/pets.ts';
import { parseSettings, petChoices } from '../src/shared/settings.ts';

const own = (id, name, category, n, deletedAt) => ({ id, name, category, createdAt: `2026-11-0${n}T00:00:00Z`, deletedAt });
const base = {
  target: 120, minutes: 60, remaining: 60, state: 'open', risky: false, daysLeft: 4,
  minutesToday: 0, idleDays: 2, dayFull: false, chainRisk: false,
};

test('konuya göre hayvan', () => {
  assert.equal(speciesFor('Gitar gelişimi', ''), 'kus');
  assert.equal(speciesFor('Takı tasarımı', 'Atölye'), 'kunduz');
  assert.equal(speciesFor('Yazılım', ''), 'tilki');
  assert.equal(speciesFor('İngilizce', 'Dil'), 'kurbaga');
  assert.equal(speciesFor('Sabahları', 'Spor'), 'tavsan');
  assert.equal(speciesFor('Kitap okuma', ''), 'baykus');
  assert.equal(speciesFor('Koleksiyon', 'Transport'), null);
});

test('eşleşmeyen alanlar farklı hayvan alır; silinen alan ötekileri değiştirmez', () => {
  const a = own('a', 'Xyz', '', 1);
  const b = own('b', 'Qwe', '', 2);
  const c = own('c', 'Gitar', '', 3);
  const all = assignPets([c, a, b]);
  assert.equal(new Set(Object.values(all).map((x) => x.species)).size, 3);
  const after = assignPets([{ ...a, deletedAt: '2026-12-01' }, b, c]);
  assert.deepEqual(after.b, all.b);
  assert.deepEqual(after.c, all.c);
});

test('aynı tür ikinci kez gelirse renk tonu değişir; elle seçim geçerli', () => {
  const list = [own('a', 'Gitar', '', 1), own('b', 'Piyano', '', 2)];
  const p = assignPets(list);
  assert.deepEqual([p.a, p.b], [{ species: 'kus', variant: 0 }, { species: 'kus', variant: 1 }]);
  assert.equal(assignPets(list, { b: 'penguen' }).b.species, 'penguen');
  assert.equal(assignPets(list, { b: 'ejderha' }).b.species, 'kus');
});

test('ruh hali', () => {
  assert.equal(petMood({ ...base, state: 'sealed', remaining: 0 }), 'joy');
  assert.equal(petMood({ ...base, minutesToday: 20 }), 'happy');
  assert.equal(petMood({ ...base, minutesToday: 20, dayFull: true }), 'joy');
  assert.equal(petMood({ ...base, risky: true }), 'worried');
  assert.equal(petMood({ ...base, risky: true, dayFull: true }), 'worried');
  assert.equal(petMood({ ...base, idleDays: 12 }), 'asleep');
  assert.equal(petMood({ ...base, minutes: 0, remaining: 120, daysLeft: 7 }), 'calm');
});

test('zincir tehlikedeyken bütün petler durgunlaşır', () => {
  assert.equal(petMood({ ...base, state: 'sealed', chainRisk: true }), 'calm');
  assert.equal(petMood({ ...base, minutesToday: 20, chainRisk: true }), 'worried');
  assert.equal(needsHelp({ ...base, chainRisk: true }), true);
  assert.equal(needsHelp(base), false);
});

test('not o alana özeldir: süre, kalan gün ve fikir içerir', () => {
  const risk = { ...base, risky: true, daysLeft: 2, remaining: 90 };
  assert.equal(todayShare(risk), 45);
  const note = petNote('Kuş', risk, 'Arpej çalış');
  assert.match(note, /2 gün/);
  assert.match(note, /45 dk/);
  assert.match(note, /Arpej çalış/);
  assert.match(petNote('Tilki', { ...base, idleDays: 14 }), /Tilki 14 gündür/);
  assert.match(petNote('Kuş', { ...base, chainRisk: true }), /Günlük zincir tehlikede/);
});

test('pet seçimi ayarlarda doğrulanır', () => {
  const id = '11111111-2222-4333-8444-555555555555';
  const at = '2026-12-01T00:00:00.000Z';
  const s = parseSettings({
    [`pet:${id}`]: { v: 'tilki', at },
    'pet:bozuk': { v: 'tilki', at },
    [`pet:${id.replace('1', '2')}`]: { v: 5, at },
  });
  assert.deepEqual(petChoices(s), { [id]: 'tilki' });
});
