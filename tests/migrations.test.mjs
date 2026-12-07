// Veritabanı göçleri ile uygulamanın yazdığı satırlar uyumlu mu? Bellekte çalışan sahte Postgres (PGlite) kullanılır;
// gerçek veritabanına bağlanılmaz. Neden var: sunucuda kalan eski "sistem kuralı" koruması, uygulamanın gönderdiği
// rutin satırını reddedip bütün eşitlemeyi durdurmuştu ("Sistem kuralı kaldırılamaz.").
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

import { ruleRow } from '../src/shared/rule-row.ts';

const DIR = new URL('../supabase/migrations/', import.meta.url);
const files = readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
// pgvector bu sahte sunucuda yok; vektör sütunu bu testlerin konusu değil.
const sql = (f) =>
  readFileSync(new URL(f, DIR), 'utf8')
    .replace('create extension if not exists vector;', '')
    .replace('vector(1024)', 'text')
    .replace(/create index memory_chunks_embedding[^;]*;/, '');

const USER = '11111111-1111-4111-8111-111111111111';
const FAMILY = '22222222-2222-4222-8222-222222222222';
const COPY = '33333333-3333-4333-8333-333333333333';
const NEW_RULE = '44444444-4444-4444-8444-444444444444';

async function freshDb() {
  const db = new PGlite({ extensions: { pgcrypto } });
  // Supabase'in hazır getirdikleri: roller, auth şeması ve auth.uid().
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
  `);
  return db;
}

/** PostgREST'in upsert'ü gibi: yalnızca gönderilen sütunlar yazılır/güncellenir. */
async function upsert(db, table, row) {
  const cols = Object.keys(row);
  const values = cols.map((c) => (row[c] !== null && typeof row[c] === 'object' ? JSON.stringify(row[c]) : row[c]));
  await db.query(
    `insert into ${table} (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})
     on conflict (id) do update set ${cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ')}`,
    values,
  );
}

const rule = (over = {}) => ({
  id: FAMILY,
  category: 'call',
  face: 'front',
  title: 'Anne ve babanı aramayı unutma',
  intervalDays: 1,
  anchorDate: '2026-11-25',
  countsForChain: true,
  active: true,
  priority: 'medium',
  energyRequired: 'medium',
  estMinutes: 5,
  isMinimum: false,
  updatedAt: '2026-12-05T08:00:00.000Z',
  ...over,
});

test('rutin satırı eski sistem kuralı alanlarını göndermez', () => {
  const row = ruleRow(rule(), USER);
  assert.ok(!('system_key' in row) && !('is_locked' in row));
  assert.equal(row.user_id, USER);
  assert.equal(row.pin_order, null);
});

test('göçler boş veritabanında sırayla çalışır, eski aile rutini eşitlemeyi durdurmaz', async () => {
  const db = await freshDb();
  // Kilidi kaldıran göçten öncekiler: eski uygulamanın yazdığı kilitli aile kuralı ve bugünkü kopyası.
  const [before, after] = [files.filter((f) => f < '20261205'), files.filter((f) => f >= '20261205')];
  for (const f of before) await db.exec(sql(f));
  await db.exec(`insert into auth.users (id, email) values ('${USER}', 'deneme@ornek.test')`);
  await db.exec(`insert into profiles (id) values ('${USER}') on conflict do nothing`);
  await db.exec(`insert into recurring_rules (id, user_id, system_key, category, title, is_locked, pin_order)
                 values ('${FAMILY}', '${USER}', 'family_call', 'call', 'Anne ve babanı aramayı unutma', true, 0)`);
  await db.exec(`insert into tasks (id, user_id, rule_id, category, title, plan_date)
                 values ('${COPY}', '${USER}', '${FAMILY}', 'call', 'Anne ve babanı aramayı unutma', current_date)`);

  for (const f of after) await db.exec(sql(f));

  // Uygulamanın bugünkü satırları: güncelle, kaldır, kopyayı sil, yeni rutin ekle.
  await upsert(db, 'recurring_rules', ruleRow(rule({ title: 'Ailemi ara' }), USER));
  await upsert(db, 'recurring_rules', ruleRow(rule({ active: false }), USER));
  await db.exec(`update tasks set deleted_at = now() where id = '${COPY}'`);
  await upsert(db, 'recurring_rules', ruleRow(rule({ id: NEW_RULE, title: 'Su iç', schedule: { kind: 'week', days: [1, 3] } }), USER));

  const { rows } = await db.query('select id, system_key, is_locked, active from recurring_rules order by id');
  assert.deepEqual(rows, [
    { id: FAMILY, system_key: null, is_locked: false, active: false },
    { id: NEW_RULE, system_key: null, is_locked: false, active: true },
  ]);
  const copy = await db.query(`select deleted_at is not null as gone from tasks where id = '${COPY}'`);
  assert.equal(copy.rows[0].gone, true);
  await db.close();
});

test('sesli görev kayıtları istemciye yalnızca okunur (kota silinerek sıfırlanamaz)', async () => {
  const db = await freshDb();
  for (const f of files) await db.exec(sql(f));
  const { rows } = await db.query(`select policyname, cmd from pg_policies where tablename = 'ingest_logs'`);
  assert.deepEqual(rows, [{ policyname: 'own_logs_read', cmd: 'SELECT' }]);
  // Tekrar çalıştırmak güvenli
  await db.exec(sql(files.at(-1)));
});
