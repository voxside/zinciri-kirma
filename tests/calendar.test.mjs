import assert from 'node:assert/strict';
import { test } from 'node:test';

import { monthWeeks, shiftMonth, weekOf } from '../src/shared/calendar.ts';
import { carryAction, lastDueDay, missingRuleInstances, parseRuleSchedule, ruleDueOn } from '../src/shared/day-plan.ts';

const rule = (schedule, o = {}) => ({ id: 'r', intervalDays: 14, anchorDate: '2026-11-01', active: true, schedule, ...o });

test('ay ızgarası Pazartesi başlar ve ayın tüm günlerini kapsar', () => {
  for (const m of ['2026-11', '2026-02', '2027-02', '2024-02', '2026-08']) {
    const days = monthWeeks(m).flat();
    assert.equal(days.length % 7, 0);
    assert.equal(new Date(days[0] + 'T00:00:00Z').getUTCDay(), 1);
    const last = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate();
    assert.equal(days.filter((d) => d.startsWith(m)).length, last, m);
  }
  assert.deepEqual(weekOf('2026-12-06'), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
});

test('haftanın belirli günleri: yalnızca o gün üretilir, kaçırılan devretmez', () => {
  const r = rule({ kind: 'week', days: [1, 3] });
  assert.equal(ruleDueOn(r, '2026-11-30'), true);
  assert.equal(ruleDueOn(r, '2026-12-01'), false);
  assert.equal(missingRuleInstances([], [r], '2026-11-30').length, 1);
  assert.equal(missingRuleInstances([], [r], '2026-12-01').length, 0, 'Pazartesi kaçtıysa Salı üretilmez');
  const missed = { status: 'pending', planDate: '2026-11-30', ruleId: 'r' };
  assert.equal(carryAction(missed, () => r, '2026-12-01'), 'skip');
  assert.equal(missingRuleInstances([missed], [r], '2026-12-02').length, 1, 'eski bekleyen yenisini engellemez');
});

test('ayın günleri: 31, kısa ayda son güne düşer', () => {
  const r = rule({ kind: 'month', days: [15, 30, 31] });
  assert.deepEqual(['2026-11-15', '2026-11-30', '2027-02-28', '2027-02-27', '2026-12-30', '2026-12-31'].map((d) => ruleDueOn(r, d)), [true, true, true, false, true, true]);
  assert.equal(lastDueDay(r, '2027-03-10'), '2027-02-28');
});

test('seçili tarihler: yapılmayan devreder, uygulama açılmadıysa kaybolmaz', () => {
  const r = rule({ kind: 'dates', dates: ['2026-12-03', '2026-12-20'] });
  assert.equal(lastDueDay(r, '2026-12-02'), null);
  assert.deepEqual(missingRuleInstances([], [r], '2026-12-05').map((x) => x.dueDay), ['2026-12-03']);
  assert.equal(carryAction({ status: 'pending', planDate: '2026-12-03', ruleId: 'r' }, () => r, '2026-12-05'), 'carry');
  assert.equal(missingRuleInstances([{ ruleId: 'r', planDate: '2026-12-05', status: 'pending' }], [r], '2026-12-06').length, 0);
  assert.equal(ruleDueOn(rule({ kind: 'dates', dates: ['2026-10-01'] }), '2026-10-01'), false, 'başlangıçtan önce vade yok');
});

test('bozuk gün seçimi yok sayılır; aralıklı kurallar eskisi gibi', () => {
  for (const bad of [null, 'x', {}, { kind: 'week', days: [] }, { kind: 'week', days: [9] }, { kind: 'dates', dates: ['dün'] }, { kind: 'yil', days: [1] }])
    assert.equal(parseRuleSchedule(bad), null, JSON.stringify(bad));
  assert.deepEqual(parseRuleSchedule({ kind: 'month', days: [31, 1, 1, 40] }), { kind: 'month', days: [1, 31] });
  const weekly = rule(null, { intervalDays: 7, anchorDate: '2026-11-20' });
  assert.equal(lastDueDay(weekly, '2026-11-30'), '2026-11-27');
  assert.equal(carryAction({ status: 'pending', planDate: '2026-11-27', ruleId: 'r' }, () => weekly, '2026-11-30'), 'carry');
});
