import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyMinutes, projectsNeedingSession, sessionGain, sessionProjectId, wantsSessions } from '../src/shared/project-plan.ts';

const T = '2026-12-08';
const proj = (o = {}) => ({ id: 'p1', category: 'project', status: 'pending', planDate: null, ...o });

test('teslim tarihi ya da süresi olan açık proje planlanır', () => {
  assert.equal(wantsSessions(proj({ dueDate: '2026-12-10' }), T), true);
  assert.equal(wantsSessions(proj({ effortMinutes: 600 }), T), true);
  assert.equal(wantsSessions(proj(), T), false);
  assert.equal(wantsSessions(proj({ dueDate: '2026-12-01' }), T), false);
  assert.equal(wantsSessions(proj({ dueDate: '2026-12-10', status: 'done' }), T), false);
  assert.equal(wantsSessions(proj({ effortMinutes: 60, progress: 100 }), T), false);
  assert.equal(wantsSessions({ ...proj({ dueDate: '2026-12-10' }), category: 'todo' }, T), false);
});

test('günlük süre: kalan çalışma ÷ kalan gün, 15–180 dk sınırı', () => {
  // 10 saat, teslim 4 gün sonra (bugün dahil 5 gün) → 120 dk
  assert.equal(dailyMinutes(proj({ effortMinutes: 600, dueDate: '2026-12-12' }), T), 120);
  // yarısı bitmiş → 60 dk
  assert.equal(dailyMinutes(proj({ effortMinutes: 600, dueDate: '2026-12-12', progress: 50 }), T), 60);
  // teslim bugün, çok iş → 180 tavan
  assert.equal(dailyMinutes(proj({ effortMinutes: 900, dueDate: T }), T), 180);
  // teslim yok, 10 güne yayılı → 60
  assert.equal(dailyMinutes(proj({ effortMinutes: 600, spanDays: 10 }), T), 60);
  // süre yok → 30
  assert.equal(dailyMinutes(proj({ dueDate: '2026-12-20' }), T), 30);
  // az iş → 15 taban
  assert.equal(dailyMinutes(proj({ effortMinutes: 20, dueDate: '2026-12-20' }), T), 15);
});

test('oturum ilerlemesi', () => {
  assert.equal(sessionGain(proj({ effortMinutes: 600 }), 120), 20);
  assert.equal(sessionGain(proj(), 30), 10);
  assert.equal(sessionGain(proj({ effortMinutes: 6000 }), 15), 1);
});

test('aynı projeye günde bir oturum', () => {
  const p = proj({ dueDate: '2026-12-12' });
  assert.deepEqual(projectsNeedingSession([p], T).map((x) => x.id), ['p1']);
  const s = { id: 's', category: 'todo', status: 'pending', planDate: T, sourceRef: 'project:p1' };
  assert.deepEqual(projectsNeedingSession([p, s], T), []);
  const old = { ...s, planDate: '2026-12-07' };
  assert.equal(projectsNeedingSession([p, old], T).length, 1);
  assert.equal(sessionProjectId('project:abc'), 'abc');
  assert.equal(sessionProjectId('class:x'), null);
});
