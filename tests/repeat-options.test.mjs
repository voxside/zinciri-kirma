// "Yeni" penceresinin tekrar seçenekleri: Her gün · Sadece hafta içi · Takvimden seç (+ Tek sefer). Kayıt biçimi aynı.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { applyChoice, CHOICE_LABEL, choiceOf, choicesFor, WEEKDAYS } from '../src/shared/repeat-options.ts';

const V = { mode: 'once', week: [], month: [], dates: [] };

test('üç seçenek (izin verilen listelerde dördüncüsü Tek sefer)', () => {
  assert.deepEqual(choicesFor(false), ['daily', 'weekdays', 'dates']);
  assert.deepEqual(choicesFor(true), ['once', 'daily', 'weekdays', 'dates']);
  assert.deepEqual(choicesFor(false).map((c) => CHOICE_LABEL[c]), ['Her gün', 'Sadece hafta içi (Pzt–Cum)', 'Takvimden seç']);
});

test('hafta içi = haftanın günleri kuralı, Pazartesi–Cuma', () => {
  const v = applyChoice(V, 'weekdays');
  assert.equal(v.mode, 'week');
  assert.deepEqual(v.week, [1, 2, 3, 4, 5]);
  assert.deepEqual(WEEKDAYS, [1, 2, 3, 4, 5]);
  assert.equal(choiceOf(v), 'weekdays');
  assert.equal(choiceOf({ ...v, week: [5, 4, 3, 2, 1] }), 'weekdays', 'sıra önemli değil');
  assert.equal(choiceOf({ ...v, week: [1, 3] }), 'other', 'başka günler eski seçim olarak kalır');
});

test('her gün ve takvimden seç; takvimde seçilen günler korunur', () => {
  assert.equal(applyChoice(V, 'daily').mode, '1');
  assert.equal(choiceOf(applyChoice(V, 'daily')), 'daily');
  const picked = { ...V, mode: 'dates', dates: ['2026-12-08', '2026-12-10'] };
  assert.equal(choiceOf(picked), 'dates');
  assert.deepEqual(applyChoice(applyChoice(picked, 'daily'), 'dates').dates, picked.dates);
  assert.equal(choiceOf(applyChoice(picked, 'once')), 'once');
});

test('eski kurallar (3 günde bir, ayın günleri) düzenlenirken bozulmaz', () => {
  assert.equal(choiceOf({ ...V, mode: '3' }), 'other');
  assert.equal(choiceOf({ ...V, mode: '14' }), 'other');
  assert.equal(choiceOf({ ...V, mode: 'month', month: [1, 15] }), 'other');
});
