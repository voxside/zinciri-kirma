// Arkadaşlık kuralları: davet kodu, hafta hesabı, sıralama, bildirim metinleri.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  dayIn,
  eveningReminder,
  isFriendCode,
  normalizeFriendCode,
  nudgePush,
  rateForToday,
  weekStart,
  weeklyLeaderboard,
  weeklyStats,
} from '../src/shared/friends.ts';

test('kod: boşluk atılır, büyük harf, ön ek tamamlanır', () => {
  assert.equal(normalizeFriendCode(' znc-ab 2cd '), 'ZNC-AB2CD');
  assert.equal(normalizeFriendCode('zncab2cd'), 'ZNC-AB2CD');
  assert.equal(normalizeFriendCode('ab2cd'), 'ZNC-AB2CD');
  assert.ok(isFriendCode('ZNC-AB2CD'));
  assert.ok(!isFriendCode('ZNC-AB0CD'), '0 kullanılmaz');
  assert.ok(!isFriendCode('ZNC-AB2C'));
});

test('hafta Pazartesi başlar', () => {
  assert.equal(weekStart('2026-12-11'), '2026-12-07'); // Cuma
  assert.equal(weekStart('2026-12-07'), '2026-12-07'); // Pazartesi
  assert.equal(weekStart('2026-12-13'), '2026-12-07'); // Pazar
});

test('haftalık özet: sağlam günler ve ortalama yüzde', () => {
  const days = {
    '2026-12-06': { status: 'full', targetPoints: 10, earnedPoints: 10 }, // geçen hafta, sayılmaz
    '2026-12-07': { status: 'full', targetPoints: 10, earnedPoints: 10 },
    '2026-12-08': { status: 'broken', targetPoints: 10, earnedPoints: 4 },
    '2026-12-09': { status: 'saved', targetPoints: 10, earnedPoints: 6 },
  };
  // Çarşamba: 3 gün; bugün (09) kaydı varsa da bugünün canlı değeri kullanılır
  const s = weeklyStats(days, '2026-12-09', 50, false);
  assert.deepEqual(s, { weekStartDate: '2026-12-07', activeDays: 1, avgCompletion: Math.round((100 + 40 + 50) / 3) });
  assert.equal(weeklyStats(days, '2026-12-09', 100, true).activeDays, 2);
});

test('sıralama: aktif gün, sonra yüzde, sonra zincir; eski hafta 0 sayılır; eşitler aynı sırada', () => {
  const base = { characterId: null, isMe: false, weekStartDate: '2026-12-07' };
  const rows = weeklyLeaderboard(
    [
      { ...base, id: 'a', name: 'Ada', weeklyActiveDays: 3, weeklyAvgCompletion: 70, streak: 5 },
      { ...base, id: 'b', name: 'Bora', weeklyActiveDays: 3, weeklyAvgCompletion: 80, streak: 1 },
      { ...base, id: 'c', name: 'Cem', weeklyActiveDays: 7, weeklyAvgCompletion: 100, streak: 9, weekStartDate: '2026-11-30' },
      { ...base, id: 'd', name: 'Deniz', weeklyActiveDays: 3, weeklyAvgCompletion: 70, streak: 5, isMe: true },
    ],
    '2026-12-11',
  );
  assert.deepEqual(rows.map((r) => [r.id, r.rank]), [['b', 1], ['a', 2], ['d', 2], ['c', 4]]);
  assert.equal(rows.at(-1).weeklyActiveDays, 0);
});

test('bildirim metinleri', () => {
  assert.deepEqual(nudgePush('Emre', 'dont_break'), { title: 'Emre seni dürttü 👋', body: 'Zinciri kırma!', url: '/' });
  assert.equal(nudgePush('  ', 'keep_going').title, 'Bir arkadaşın seni dürttü 👋');
  assert.equal(eveningReminder(4).title, 'Zincirin tehlikede! 🔥');
  assert.equal(eveningReminder(4).body, '4 günlük zincirini kırmamak için bugünkü görevlerini tamamla.');
  assert.equal(eveningReminder(0).title, 'Yeni bir zincir başlat! ⛓️');
});

test('İstanbul günü ve bugünkü yüzde', () => {
  assert.equal(dayIn(new Date('2026-12-10T21:30:00Z')), '2026-12-11'); // TR 00:30
  assert.equal(dayIn(new Date('2026-12-10T20:30:00Z')), '2026-12-10');
  assert.equal(rateForToday(80, '2026-12-10', '2026-12-11'), 0);
  assert.equal(rateForToday(80, '2026-12-11', '2026-12-11'), 80);
});
