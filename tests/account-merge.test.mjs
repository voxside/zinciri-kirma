import assert from 'node:assert/strict';
import { test } from 'node:test';

import { joinAccount } from '../src/shared/account-merge.ts';

const ids = () => {
  let n = 0;
  return { random: () => `new${++n}`, ruleInstance: (r, d) => `${r}@${d}`, classInstance: (b, d) => `${b}#${d}` };
};
const task = (id, extra = {}) => ({ id, title: id, status: 'pending', source: 'manual', planDate: '2026-11-30', ...extra });
const none = () => ({ tasks: new Set(), rules: new Set(), blocks: new Set() });

test('başka hesaba ait kimlikler yenilenir, bağlantılar korunur', () => {
  const out = joinAccount(
    {
      tasks: [
        task('p', { title: 'Proje' }),
        task('s', { sourceRef: 'project:p' }),
        task('ri', { ruleId: 'r' }),
        task('ci', { sourceRef: 'class:b' }),
      ],
      rules: [{ id: 'r' }],
      blocks: [{ id: 'b' }],
    },
    none(),
    ids(),
  );
  const [rule] = out.rules;
  const [block] = out.blocks;
  assert.notEqual(rule.id, 'r');
  const [p, s, ri, ci] = out.tasks;
  assert.equal(s.sourceRef, `project:${p.id}`);
  assert.equal(ri.ruleId, rule.id);
  assert.equal(ri.id, `${rule.id}@2026-11-30`);
  assert.equal(ci.sourceRef, `class:${block.id}`);
  assert.equal(ci.id, `${block.id}#2026-11-30`);
});

test('bu hesapta zaten olan satırlar aynı kimlikle kalır', () => {
  const out = joinAccount(
    { tasks: [task('t', { ruleId: 'r' })], rules: [{ id: 'r' }], blocks: [] },
    { tasks: new Set(['t']), rules: new Set(['r']), blocks: new Set() },
    ids(),
  );
  assert.equal(out.tasks[0].id, 't');
  assert.equal(out.rules[0].id, 'r');
});

test('el değmemiş örnekler dolu hesaba taşınmaz; tamamlanan veya kullanıcının görevi taşınır', () => {
  const local = { tasks: [task('a', { title: 'Süt' }), task('b', { title: 'Süt', status: 'done' }), task('c')], rules: [], blocks: [] };
  const full = joinAccount(local, { ...none(), tasks: new Set(['x']) }, ids());
  assert.deepEqual(full.tasks.map((t) => `${t.title}:${t.status}`), ['Süt:done', 'c:pending']);
  assert.equal(joinAccount(local, none(), ids()).tasks.length, 3);
});
