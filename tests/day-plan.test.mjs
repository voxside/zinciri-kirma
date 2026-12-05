// Çalıştır: npm test   (Node TypeScript dosyalarını doğrudan okur; ek paket gerekmez)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addDays,
  carryAction,
  chainStart,
  closingStatus,
  computeDay,
  computeStreak,
  diffDays,
  EXAMPLE_REF,
  FLEX_FROM,
  flexStatus,
  lastDueDay,
  missingRuleInstances,
  projectToday,
  rulesDueWithoutCopy,
} from '../src/shared/day-plan.ts';
import { eventOnDay } from '../src/shared/events.ts';

const task = (o = {}) => ({
  category: 'todo',
  status: 'pending',
  priority: 'medium',
  energyRequired: 'medium',
  planDate: '2026-11-30',
  isMinimum: false,
  ...o,
});
const rule = (o = {}) => ({ id: 'r1', intervalDays: 1, anchorDate: '2026-11-01', active: true, ...o });

test('tarih: ay, yıl ve yaz saati sınırları', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(diffDays('2026-03-28', '2026-03-30'), 2);
});

test('gün: boş gün tam sayılmaz, atlanan görev hedefe girmez', () => {
  assert.equal(computeDay([], false).isFull, false);
  const p = computeDay([task({ status: 'done' }), task({ status: 'skipped' })], false);
  assert.equal(p.isFull, true);
});

test('zor gün: kritikler bitince kurtarılır, yalnızca mod açıkken', () => {
  const ts = [task({ status: 'done', isMinimum: true }), task()];
  assert.equal(closingStatus(computeDay(ts, true)), 'saved');
  assert.equal(closingStatus(computeDay(ts, false)), 'broken');
});

test('esneme günü: haftanın ilk kaçırılan günü zinciri koparmaz, ikincisi koparır', () => {
  // 2026-12-07 Pazartesi
  const days = {};
  const close = (day, status, target = 5) => (days[day] = flexStatus(status, target, day, (d) => days[d]));
  assert.equal(close('2026-12-08', 'broken'), 'frozen', 'haftanın ilk kaçırması');
  assert.equal(close('2026-12-10', 'broken'), 'broken', 'aynı haftada ikinci kaçırma');
  assert.equal(close('2026-12-09', 'full'), 'full');
  assert.equal(close('2026-12-11', 'saved'), 'saved');
  // Görevi olmayan gün etkilenmez
  assert.equal(close('2026-12-12', 'broken', 0), 'broken');
  // Pazartesi hak yenilenir
  assert.equal(close('2026-12-14', 'broken'), 'frozen');
  // Kural geriye işlemez
  assert.equal(flexStatus('broken', 5, addDays(FLEX_FROM, -1), () => undefined), 'broken');
  assert.equal(flexStatus('broken', 5, FLEX_FROM, () => undefined), 'frozen');
  // Pazar, haftanın son günü: o hafta perşembe esnemişse kırık kalır
  assert.equal(flexStatus('broken', 5, '2026-12-20', (d) => (d === '2026-12-17' ? 'frozen' : undefined)), 'broken');
});

test('seri: esneme günü seriyi bitirmez ama saymaz', () => {
  const days = { '2026-12-09': 'full', '2026-12-08': 'frozen', '2026-12-07': 'full', '2026-12-06': 'full' };
  assert.equal(computeStreak((d) => days[d], '2026-12-10', 'in_progress'), 3);
  assert.equal(computeStreak((d) => days[d], '2026-12-10', 'full'), 4);
  assert.equal(computeStreak((d) => days[d], '2026-12-10', 'frozen'), 3);
});

test('seri: eksik gün seriyi bitirir, 14 günden uzun sayılır', () => {
  const days = {};
  for (let i = 1; i <= 20; i++) days[addDays('2026-11-30', -i)] = 'full';
  assert.equal(computeStreak((d) => days[d], '2026-11-30', 'in_progress'), 20);
  assert.equal(computeStreak((d) => days[d], '2026-11-30', 'full'), 21);
  delete days['2026-11-28'];
  assert.equal(computeStreak((d) => days[d], '2026-11-30', 'in_progress'), 1);
});

test('kural: vade günü uygulama açılmadıysa kaybolmaz', () => {
  const r = rule({ intervalDays: 7, anchorDate: '2026-11-20' }); // vade: 27 Kasım
  assert.equal(lastDueDay(r, '2026-11-30'), '2026-11-27');
  const m = missingRuleInstances([], [r], '2026-11-30');
  assert.deepEqual(m.map((x) => x.dueDay), ['2026-11-27']);
});

test('kural: başlamamış, pasif, bekleyen kopyası olan veya yapılmış kural üretmez', () => {
  const weekly = rule({ intervalDays: 7, anchorDate: '2026-11-20' });
  const inst = (o) => task({ ruleId: 'r1', ...o });
  assert.equal(missingRuleInstances([], [rule({ anchorDate: '2026-12-05' })], '2026-11-30').length, 0);
  assert.equal(missingRuleInstances([], [rule({ active: false })], '2026-11-30').length, 0);
  assert.equal(missingRuleInstances([inst({ planDate: '2026-11-21' })], [weekly], '2026-11-30').length, 0);
  assert.equal(missingRuleInstances([inst({ planDate: '2026-11-28', status: 'done' })], [weekly], '2026-11-30').length, 0);
  assert.equal(missingRuleInstances([inst({ planDate: '2026-11-21', status: 'done' })], [weekly], '2026-11-30').length, 1);
});

test('kural: bugün için silinen (atlanan) kopya yeniden üretilmez', () => {
  const t = task({ ruleId: 'r1', status: 'skipped' });
  assert.equal(missingRuleInstances([t], [rule()], '2026-11-30').length, 0);
  assert.equal(missingRuleInstances([t], [rule()], '2026-12-01').length, 1);
});

test('devir: günlük kural atlanır, diğerleri taşınır', () => {
  const daily = rule();
  const weekly = rule({ id: 'r2', intervalDays: 7 });
  const by = (id) => ({ r1: daily, r2: weekly })[id];
  const old = { planDate: '2026-11-26' };
  assert.equal(carryAction(task({ ...old, ruleId: 'r1' }), by, '2026-11-30'), 'skip');
  assert.equal(carryAction(task({ ...old, ruleId: 'r2' }), by, '2026-11-30'), 'carry');
  assert.equal(carryAction(task(old), by, '2026-11-30'), 'carry');
  assert.equal(carryAction(task({ ...old, status: 'done' }), by, '2026-11-30'), 'keep');
  assert.equal(carryAction(task({ planDate: null }), by, '2026-11-30'), 'keep');
  assert.equal(carryAction(task({ planDate: '2026-12-02' }), by, '2026-11-30'), 'keep');
});

test('sabah brifingi: uygulama günlerce açılmasa da bugünün planı dolu', () => {
  const p = projectToday(
    [task({ planDate: '2026-11-26' }), task({ planDate: '2026-11-26', ruleId: 'r1' })],
    [rule()],
    '2026-11-30',
  );
  assert.equal(p.planned.length, 0);
  assert.equal(p.carried.length, 1);
  assert.deepEqual(p.upcomingRules.map((x) => x.rule.id), ['r1']);
});

test('takvim: saatli, geceyi aşan ve tüm gün etkinlikler doğru güne düşer', () => {
  const ist = (d) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const on = (e, day) => eventOnDay({ ends_at: null, all_day: false, ...e }, day, ist);
  const night = { starts_at: '2026-11-30T22:00:00+03:00', ends_at: '2026-12-01T01:00:00+03:00' };
  assert.equal(on(night, '2026-11-30'), true);
  assert.equal(on(night, '2026-12-01'), true);
  const untilMidnight = { starts_at: '2026-11-30T22:00:00+03:00', ends_at: '2026-12-01T00:00:00+03:00' };
  assert.equal(on(untilMidnight, '2026-12-01'), false);
  const allUtc = { all_day: true, starts_at: '2026-12-01T00:00:00Z', ends_at: '2026-12-02T00:00:00Z' };
  const allLocal = { all_day: true, starts_at: '2026-12-01T00:00:00+03:00', ends_at: '2026-12-02T00:00:00+03:00' };
  for (const e of [allUtc, allLocal]) {
    assert.equal(on(e, '2026-11-30'), false);
    assert.equal(on(e, '2026-12-01'), true);
    assert.equal(on(e, '2026-12-02'), false);
  }
});

test('açılmayan gün: vadesi olan rutinler kaçırılmış sayılır, gün hedefsiz geçmez', () => {
  const daily = rule();
  const weekly = rule({ id: 'r2', schedule: { kind: 'week', days: [1] } }); // pazartesi
  const later = rule({ id: 'r3', anchorDate: '2026-12-10' });
  const off = rule({ id: 'r4', active: false });
  const rules = [daily, weekly, later, off];
  // 2026-12-07 pazartesi; o gün hiç görev kopyası yok
  assert.deepEqual(rulesDueWithoutCopy([], rules, '2026-12-07').map((r) => r.id), ['r1', 'r2']);
  assert.deepEqual(rulesDueWithoutCopy([], rules, '2026-12-08').map((r) => r.id), ['r1']);
  // O güne kopyası varsa (uygulama açılmış) yeniden eklenmez
  assert.deepEqual(rulesDueWithoutCopy([{ ruleId: 'r1', planDate: '2026-12-08' }], rules, '2026-12-08'), []);
  // Hedef > 0 → kapanış "kırık"
  const p = computeDay(rulesDueWithoutCopy([], rules, '2026-12-08').map(() => task()), false);
  assert.ok(p.targetPoints > 0);
  assert.equal(closingStatus(p), 'broken');
});

test('örnek görev: bekleyen zincire sayılmaz, tamamlanan sayılır', () => {
  const ex = (o) => task({ sourceRef: EXAMPLE_REF, ...o });
  // Yalnızca bekleyen örnek: hedef yok (kedi üzülmez, gün örnek yüzünden dolmamış sayılmaz)
  assert.equal(computeDay([ex()], false).targetPoints, 0);
  // Kendi görevini bitirip örneği unutan kişinin günü dolar
  const mine = task({ status: 'done' });
  assert.equal(computeDay([mine, ex()], false).isFull, true);
  // Örneği tamamlamak da günü doldurur (ilk denemede kutlama)
  const p = computeDay([ex({ status: 'done' })], false);
  assert.deepEqual([p.targetPoints > 0, p.isFull], [true, true]);
  // Düzenlenip sıradan göreve dönen (işareti kalkan) görev normal sayılır
  assert.equal(computeDay([mine, task()], false).isFull, false);
});

test('zincir başlangıcı: cihazın ilk günü, ama hesaptan gelen daha eski halkalar gizlenmez', () => {
  assert.equal(chainStart('2026-12-05', {}), '2026-12-05');
  assert.equal(chainStart('2026-12-05', { '2026-12-06': {} }), '2026-12-05');
  assert.equal(chainStart('2026-12-05', { '2026-12-01': {}, '2026-11-20': {} }), '2026-11-20');
});
