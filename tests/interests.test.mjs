import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  daysLeftInWeek, formatMinutes, mentorSignals, timerMinutes, weekLinks, weekProgress, weekStart, weekStreak, withTarget,
} from '../src/shared/interests.ts';

// 2026-11-30 Pazartesi
const interest = (extra = {}) => ({ id: 'i', name: 'Takı', startDay: '2026-11-02', targets: [{ from: '2026-11-02', min: 120 }], ...extra });
const s = (day, minutes, interestId = 'i', extra = {}) => ({ interestId, day, minutes, ...extra });

test('hafta sınırları: Pazartesi başlar, Pazar biter', () => {
  assert.equal(weekStart('2026-11-30'), '2026-11-30');
  assert.equal(weekStart('2026-12-06'), '2026-11-30');
  assert.equal(weekStart('2027-01-01'), '2026-12-28');
  assert.equal(daysLeftInWeek('2026-11-30'), 7);
  assert.equal(daysLeftInWeek('2026-12-06'), 1);
});

test('çalışılmayan gün kırmaz: hafta Pazar sonuna kadar açıktır', () => {
  for (const day of ['2026-11-30', '2026-12-03', '2026-12-06'])
    assert.equal(weekProgress(interest(), [], '2026-11-30', day).state, 'open', day);
  assert.equal(weekProgress(interest(), [], '2026-11-30', '2026-12-07').state, 'broken');
});

test('hedef dolduğu anda mühürlenir ve hafta kapanınca da mühürlü kalır', () => {
  const list = [s('2026-11-30', 60), s('2026-12-01', 60)];
  assert.equal(weekProgress(interest(), list, '2026-11-30', '2026-12-01').state, 'sealed');
  assert.equal(weekProgress(interest(), list, '2026-11-30', '2026-12-20').state, 'sealed');
  const p = weekProgress(interest(), [s('2026-11-30', 45), s('2026-12-07', 60), s('2026-11-29', 60), s('2026-12-01', 60, 'i', { deletedAt: 'x' })], '2026-11-30', '2026-12-01');
  assert.deepEqual([p.minutes, p.remaining, p.state], [45, 75, 'open']);
  assert.equal(formatMinutes(p.remaining), '1s 15dk');
});

test('risk uyarısı yalnızca haftanın sonunda ve tempo yetişmiyorsa', () => {
  const r = (list, day) => weekProgress(interest(), list, '2026-11-30', day).risky;
  assert.equal(r([], '2026-11-30'), false);
  assert.equal(r([], '2026-12-03'), false);
  assert.equal(r([], '2026-12-04'), true);
  assert.equal(r([s('2026-12-01', 90)], '2026-12-04'), false);
  assert.equal(r([s('2026-12-01', 119)], '2026-12-06'), true);
  assert.equal(r([s('2026-12-01', 120)], '2026-12-06'), false);
});

test('hafta ortasında başlanan ilk hafta kırılmaz ama mühürlenebilir', () => {
  const i = interest({ startDay: '2026-12-04', targets: [{ from: '2026-11-30', min: 120 }] });
  assert.equal(weekProgress(i, [], '2026-11-30', '2026-12-08').state, 'grace');
  assert.equal(weekProgress(i, [s('2026-12-05', 120)], '2026-11-30', '2026-12-08').state, 'sealed');
  assert.equal(weekProgress(i, [], '2026-11-23', '2026-12-08').state, 'none');
  assert.equal(weekProgress(i, [], '2026-12-07', '2026-12-14').state, 'broken');
});

test('hedef değişince geçmiş haftalar yeniden yargılanmaz', () => {
  const i = interest({ targets: withTarget([{ from: '2026-11-02', min: 60 }], '2026-11-30', 300) });
  const list = [s('2026-11-24', 60)];
  assert.equal(weekProgress(i, list, '2026-11-23', '2026-12-01').state, 'sealed');
  assert.equal(weekProgress(i, list, '2026-11-30', '2026-12-01').target, 300);
  assert.deepEqual(withTarget(i.targets, '2026-11-30', 90), [{ from: '2026-11-02', min: 60 }, { from: '2026-11-30', min: 90 }]);
  assert.equal(weekProgress(interest({ targets: [{ from: '2026-11-02', min: 0 }] }), [], '2026-11-02', '2026-12-01').state, 'none');
});

test('haftalık seri: süren hafta bitirmez, kırık hafta bitirir', () => {
  const i = interest();
  const list = [s('2026-11-03', 120), s('2026-11-17', 120), s('2026-11-25', 120)];
  assert.equal(weekStreak(i, list, '2026-12-01'), 2);
  assert.equal(weekStreak(i, [...list, s('2026-12-01', 120)], '2026-12-01'), 3);
  assert.deepEqual(weekLinks(i, list, '2026-12-01', 5).map((x) => x.state), ['sealed', 'broken', 'sealed', 'sealed', 'open']);
});

test('mentor işaretleri: risk, kırık hafta, ihmal ve tek alana sıkışma', () => {
  const a = interest();
  const b = interest({ id: 'b', name: 'Müzik' });
  const list = [s('2026-12-01', 200), s('2026-11-25', 130)];
  const k = mentorSignals([a, b], list, '2026-12-05').map((x) => `${x.kind}:${x.interestId}`);
  assert.deepEqual(k, ['risk:b', 'broken:b', 'tunnel:i', 'neglected:b']);
  assert.deepEqual(mentorSignals([a], [s('2026-12-01', 120), s('2026-11-25', 120)], '2026-12-02'), []);
});

test('kronometre: aşağı yuvarlar, unutulursa 12 saatte kesilir, saat geri alınırsa eksiye düşmez', () => {
  assert.equal(timerMinutes(0, 59_999), 0);
  assert.equal(timerMinutes(0, 15 * 60_000 + 1), 15);
  assert.equal(timerMinutes(0, 1e9), 720);
  assert.equal(timerMinutes(1000, 0), 0);
});
