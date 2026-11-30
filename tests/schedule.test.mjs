import assert from 'node:assert/strict';
import { test } from 'node:test';

import { carryAction, projectToday } from '../src/shared/day-plan.ts';
import {
  attendance,
  blocksOn,
  classBlockId,
  classRef,
  conflicts,
  isBlockOn,
  missingClasses,
  normalizeTime,
  parseSchedule,
  weekdayOf,
} from '../src/shared/schedule.ts';

const block = (o = {}) => ({
  id: 'b1', weekday: 1, startTime: '09:00', endTime: '13:00', title: 'Örnek', validFrom: '2026-09-01', ...o,
});
const MON = '2026-11-30';

test('gün: haftanın doğru gününe düşer, dönem sınırları dahildir', () => {
  assert.equal(weekdayOf(MON), 1);
  assert.equal(weekdayOf('2026-12-06'), 0);
  assert.equal(isBlockOn(block(), MON), true);
  assert.equal(isBlockOn(block(), '2026-12-01'), false);
  assert.equal(isBlockOn(block({ validUntil: MON }), MON), true);
  assert.equal(isBlockOn(block({ validUntil: '2026-11-29' }), MON), false);
  assert.equal(isBlockOn(block({ validFrom: '2026-12-01' }), MON), false);
  assert.equal(isBlockOn(block({ deletedAt: 'x' }), MON), false);
});

test('sıra: aynı günün dersleri saate göre', () => {
  const b = [block({ id: 'b2', startTime: '13:00', endTime: '18:00' }), block()];
  assert.deepEqual(blocksOn(b, MON).map((x) => x.id), ['b1', 'b2']);
});

test('kopya: günde bir kez; "ders yok" denilen yeniden üretilmez, ertesi hafta yenisi gelir', () => {
  assert.equal(missingClasses([], [block()], MON).length, 1);
  const t = { sourceRef: classRef('b1'), planDate: MON, status: 'skipped' };
  assert.equal(missingClasses([t], [block()], MON).length, 0);
  assert.equal(missingClasses([t], [block()], '2026-12-07').length, 1);
  assert.equal(classBlockId(t.sourceRef), 'b1');
  assert.equal(classBlockId('project:1'), null);
});

test('devir: kaçırılan ders ertesi güne taşınmaz, plana girmez', () => {
  const t = {
    category: 'todo', status: 'pending', priority: 'medium', energyRequired: 'medium',
    planDate: MON, isMinimum: false, sourceRef: classRef('b1'),
  };
  assert.equal(carryAction(t, () => undefined, '2026-12-01'), 'keep');
  assert.equal(projectToday([t], [], '2026-12-01').carried.length, 0);
});

test('devam: katıldı, kaçırdı, ders yok ayrı sayılır; bugünkü bekleyen kaçırılmış sayılmaz', () => {
  const s = (planDate, status) => ({ sourceRef: classRef('b1'), planDate, status });
  const ts = [s('2026-11-09', 'done'), s('2026-11-16', 'pending'), s('2026-11-23', 'skipped'), s(MON, 'pending')];
  assert.deepEqual(attendance(ts, 'b1', MON), { attended: 1, missed: 1, cancelled: 1 });
});

test('çakışma: bitişik dersler çakışmaz, kesişenler ve yalnızca aynı dönemdekiler çakışır', () => {
  const b = [block()];
  const x = (o) => ({ id: 'yeni', weekday: 1, startTime: '12:00', endTime: '14:00', validFrom: '2026-09-01', ...o });
  assert.equal(conflicts(b, x({})).length, 1);
  assert.equal(conflicts(b, x({ startTime: '13:00' })).length, 0);
  assert.equal(conflicts(b, x({ weekday: 2 })).length, 0);
  assert.equal(conflicts([block({ validUntil: '2026-12-31' })], x({ validFrom: '2027-02-01' })).length, 0);
});

test('saat: farklı yazımlar', () => {
  assert.equal(normalizeTime('9'), '09:00');
  assert.equal(normalizeTime('9.30'), '09:30');
  assert.equal(normalizeTime('24:00'), null);
  assert.equal(normalizeTime('12:60'), null);
});

test('içe aktarma: Türkçe günler, kod, salon, hoca', () => {
  const { classes, errors } = parseSchedule(
    ['Pazartesi 09:00-13:00 ABC101 Örnek Ders | E007 | Dr. Ayşe Örnek', 'SALI 13.00–18.00 ABC303(A) Tasarım III | F003-004', 'çarşamba 11-13 Serbest Çalışma', '', 'Per. 14:00-18:00 İSG2001 Güvenlik I'].join('\n'),
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(classes[0], { weekday: 1, startTime: '09:00', endTime: '13:00', code: 'ABC101', title: 'Örnek Ders', room: 'E007', teacher: 'Dr. Ayşe Örnek' });
  assert.equal(classes[1].weekday, 2);
  assert.equal(classes[1].code, 'ABC303(A)');
  assert.equal(classes[2].weekday, 3);
  assert.equal(classes[2].code, undefined);
  assert.equal(classes[2].title, 'Serbest Çalışma');
  assert.equal(classes[3].weekday, 4);
  assert.equal(classes[3].code, 'İSG2001');
});

test('içe aktarma: hatalı satırlar satır numarasıyla bildirilir, doğru satırlar kalır', () => {
  const { classes, errors } = parseSchedule('Cuma 09:00-10:00 Ders\nBilmem 09:00-10:00 Ders\nCuma 12:00-11:00 Ders\nsaçma');
  assert.equal(classes.length, 1);
  assert.equal(errors.length, 3);
  assert.match(errors[0], /^2\. satır/);
});
