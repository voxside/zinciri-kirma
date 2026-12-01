// .ics: RFC 5545 biçimi, Türkçe ve uzun metin, tüm gün/saatli/tekrarlı kayıtlar.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildICSContent, escapeText, foldLine, icsFileName, rruleOf, weeklyUntil } from '../src/shared/ics.ts';

const OPT = { now: new Date('2026-12-02T09:08:07Z'), tz: 'Europe/Istanbul', offsetMin: 180 };
const build = (...e) => buildICSContent(e, OPT);
const unfold = (s) => s.replace(/\r\n /g, '').split('\r\n');

test('proje teslimi: tüm gün, UID, DTSTAMP, açıklama', () => {
  const s = build({ id: 'teslim-a1b2', title: 'Teslim: Vitrin, 2. tur; son', day: '2026-12-31', description: 'Proje\nİlgi alanı: Tasarım\n\nNot: a\\b' });
  const l = unfold(s);
  assert.equal(l[0], 'BEGIN:VCALENDAR');
  assert.equal(l.at(-2), 'END:VCALENDAR');
  for (const x of ['VERSION:2.0', 'UID:teslim-a1b2@zinciri-kirma', 'DTSTAMP:20261202T090807Z', 'DTSTART;VALUE=DATE:20261231', 'DTEND;VALUE=DATE:20270101', 'SUMMARY:Teslim: Vitrin\\, 2. tur\\; son', 'DESCRIPTION:Proje\\nİlgi alanı: Tasarım\\n\\nNot: a\\\\b']) assert.ok(l.includes(x), x);
  assert.ok(!s.includes('VTIMEZONE'));
  assert.ok(s.endsWith('\r\n') && !/[^\r]\n/.test(s));
});

test('saatli görev: yerel saat dilimi, bitiş ertesi güne taşabilir', () => {
  const l = unfold(build({ id: 'g', title: 'Gece', day: '2026-12-31', time: '23:30', minutes: 45 }));
  for (const x of ['TZID:Europe/Istanbul', 'TZOFFSETTO:+0300', 'DTSTART;TZID=Europe/Istanbul:20261231T233000', 'DTEND;TZID=Europe/Istanbul:20270101T001500']) assert.ok(l.includes(x), x);
  assert.ok(unfold(build({ id: 'g', title: 'x', day: '2026-12-31', time: '09:05' })).includes('DTEND;TZID=Europe/Istanbul:20261231T093500'));
  assert.ok(unfold(build({ id: 'g', title: 'x', day: '2026-12-31', time: '25:99' })).includes('DTSTART;VALUE=DATE:20261231')); // bozuk saat → tüm gün
  assert.ok(unfold(build({ id: 'g', title: 'x', day: '2026-12-01', endDay: '2026-12-03' })).includes('DTEND;VALUE=DATE:20261204'));
});

test('satırlar 75 baytı geçmez, Türkçe harf ve emoji bölünmez', () => {
  const s = build({ id: 'u', title: 'Ğüşçöı İ 🎨 '.repeat(30), day: '2026-12-05', description: 'ş'.repeat(400) });
  for (const line of s.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, String(Buffer.byteLength(line)));
  assert.ok(unfold(s).includes(`DESCRIPTION:${'ş'.repeat(400)}`));
  assert.ok(!s.includes('�'));
  assert.equal(foldLine('kısa'), 'kısa');
});

test('enjeksiyon: başlıktaki satır sonu yeni alan açamaz; kimlik ve dilim temizlenir', () => {
  const s = buildICSContent([{ id: 'a\r\nX:1', title: 'a\r\nATTACH:http://kotu', day: '2026-12-05', time: '10:00' }], { ...OPT, tz: 'X\r\nEVIL:1' });
  const l = unfold(s);
  assert.ok(!l.some((x) => x.startsWith('ATTACH') || x.startsWith('EVIL') || x.startsWith('X:')));
  assert.ok(l.includes('SUMMARY:a\\nATTACH:http://kotu'));
  assert.equal(escapeText('a\u0000b'), 'a b');
});

test('tarihsiz ya da adsız kayıt yazılmaz', () => {
  assert.ok(!build({ id: 'x', title: ' ', day: '2026-12-05' }, { id: 'y', title: 'a', day: 'yarın' }).includes('VEVENT'));
});

test('tekrarlar', () => {
  const r = (intervalDays, schedule) => rruleOf({ intervalDays, schedule });
  assert.equal(r(1), 'FREQ=DAILY;INTERVAL=1');
  assert.equal(r(3), 'FREQ=DAILY;INTERVAL=3');
  assert.equal(r(7), 'FREQ=WEEKLY;INTERVAL=1');
  assert.equal(r(14), 'FREQ=WEEKLY;INTERVAL=2');
  assert.equal(r(14, { kind: 'week', days: [1, 3, 0] }), 'FREQ=WEEKLY;BYDAY=MO,WE,SU');
  assert.equal(r(14, { kind: 'month', days: [1, 15, 31] }), 'FREQ=MONTHLY;BYMONTHDAY=1,15,-1');
  assert.equal(r(14, { kind: 'dates', dates: ['2026-12-05'] }), null);
  assert.equal(weeklyUntil(2, '2027-01-15'), 'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270115T235959Z');
  assert.ok(unfold(build({ id: 'r', title: 'a', day: '2026-12-05', rrule: r(1) })).includes('RRULE:FREQ=DAILY;INTERVAL=1'));
});

test('dosya adı güvenli', () => {
  assert.equal(icsFileName('Teslim: A/B "son"?'), 'Teslim A B son.ics');
  assert.equal(icsFileName('...'), 'zinciri-kirma.ics');
  assert.ok(!/[\\/:]/.test(icsFileName('../../x')));
});
