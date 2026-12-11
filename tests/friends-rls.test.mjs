// Arkadaşlık, dürtme ve push tablolarının RLS kuralları. Bellekte çalışan sahte Postgres (PGlite); gerçek veritabanı yok.
// Asıl güvence: arkadaş, öteki kişinin profiles.settings'ini ve görevlerini okuyamaz; yalnızca dar özet görünür.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const DIR = new URL('../supabase/migrations/', import.meta.url);
const files = readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
const sql = (f) =>
  readFileSync(new URL(f, DIR), 'utf8')
    .replace('create extension if not exists vector;', '')
    .replace('vector(1024)', 'text')
    .replace(/create index memory_chunks_embedding[^;]*;/, '');

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

async function db() {
  const d = new PGlite({ extensions: { pgcrypto } });
  await d.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
  `);
  for (const f of files) await d.exec(sql(f));
  // Supabase'in varsayılan tablo yetkileri (RLS yine de uygulanır).
  await d.exec(`grant usage on schema public to authenticated; grant select, insert, update, delete on all tables in schema public to authenticated;`);
  for (const [id, name] of [[A, 'Ada'], [B, 'Bora'], [C, 'Cem']]) {
    await d.exec(`insert into auth.users (id) values ('${id}'); insert into profiles (id, display_name, settings) values ('${id}', '${name}', '{"gizli":"ayar"}') on conflict (id) do update set display_name = excluded.display_name, settings = excluded.settings;`);
    await d.exec(`update social_profiles set display_name = '${name}' where id = '${id}'`);
  }
  return d;
}

/** Kullanıcı olarak çalıştır (RLS açık). */
async function as(d, uid, q, params) {
  await d.exec(`set role authenticated; select set_config('test.uid', '${uid}', false);`);
  try {
    return await d.query(q, params);
  } finally {
    await d.exec(`reset role; select set_config('test.uid', '', false);`);
  }
}
const fails = async (p) => assert.rejects(p);

test('her profile ZNC- kodu açılır, kod değiştirilemez', async () => {
  const d = await db();
  const { rows } = await d.query(`select id, friend_code from social_profiles order by id`);
  assert.equal(rows.length, 3);
  for (const r of rows) assert.match(r.friend_code, /^ZNC-[A-HJ-NP-Z2-9]{5}$/);
  const before = rows[0].friend_code;
  await as(d, A, `update social_profiles set friend_code = 'ZNC-AAAAA', current_streak = 5 where id = $1`, [A]);
  const after = (await d.query(`select friend_code, current_streak from social_profiles where id = $1`, [A])).rows[0];
  assert.equal(after.friend_code, before);
  assert.equal(after.current_streak, 5);
});

test('kodla arama yalnızca tam eşleşmede ad ve karakter döner', async () => {
  const d = await db();
  const code = (await d.query(`select friend_code from social_profiles where id = $1`, [B])).rows[0].friend_code;
  const hit = await as(d, A, `select * from find_user_by_friend_code($1)`, [` ${code.toLowerCase()} `]);
  assert.deepEqual(Object.keys(hit.rows[0]).sort(), ['display_name', 'id', 'selected_character_id']);
  assert.equal(hit.rows[0].display_name, 'Bora');
  assert.equal((await as(d, A, `select * from find_user_by_friend_code($1)`, [code.slice(0, -1)])).rows.length, 0);
  // Oturumsuz arama sonuç vermez
  assert.equal((await d.query(`select * from find_user_by_friend_code($1)`, [code])).rows.length, 0);
});

test('istek, kabul ve görünürlük kuralları', async () => {
  const d = await db();
  // Başkası adına ya da doğrudan "kabul" ile istek olmaz
  await fails(as(d, A, `insert into friendships (requester_id, addressee_id) values ($1, $2)`, [B, C]));
  await fails(as(d, A, `insert into friendships (requester_id, addressee_id, status) values ($1, $2, 'accepted')`, [A, B]));
  await fails(as(d, A, `insert into friendships (requester_id, addressee_id) values ($1, $1)`, [A]));
  const id = (await as(d, A, `insert into friendships (requester_id, addressee_id) values ($1, $2) returning id`, [A, B])).rows[0].id;
  // Ters yönde ikinci kayıt yok
  await fails(as(d, B, `insert into friendships (requester_id, addressee_id) values ($1, $2)`, [B, A]));
  // C bu kaydı görmez
  assert.equal((await as(d, C, `select * from friendships`)).rows.length, 0);
  // Kabul edilmeden özet görünmez
  assert.equal((await as(d, A, `select * from social_profiles where id = $1`, [B])).rows.length, 0);
  // İsteyen kendi isteğini kabul edemez
  await as(d, A, `update friendships set status = 'accepted' where id = $1`, [id]);
  assert.equal((await d.query(`select status from friendships where id = $1`, [id])).rows[0].status, 'pending');
  // Bekleyen istek: Bora, Ada'nın adını görür ama zincirini görmez
  const inc = (await as(d, B, `select * from my_friendships()`)).rows;
  assert.equal(inc[0].direction, 'incoming');
  assert.equal(inc[0].display_name, 'Ada');
  assert.equal(inc[0].current_streak, null);
  // Alan kişi kabul eder; tarafları değiştiremez
  await as(d, B, `update friendships set status = 'accepted', requester_id = $2 where id = $1`, [id, C]);
  const row = (await d.query(`select * from friendships where id = $1`, [id])).rows[0];
  assert.equal(row.status, 'accepted');
  assert.equal(row.requester_id, A);
  // Artık özet görünür; profiles.settings ve görevler görünmez
  assert.equal((await as(d, A, `select display_name from social_profiles where id = $1`, [B])).rows[0].display_name, 'Bora');
  assert.equal((await as(d, A, `select * from profiles where id = $1`, [B])).rows.length, 0);
  await d.query(`insert into tasks (id, user_id, category, title) values (gen_random_uuid(), $1, 'todo', 'Gizli görev')`, [B]).catch(() => {});
  assert.equal((await as(d, A, `select * from tasks where user_id = $1`, [B])).rows.length, 0);
  // C, A ile B'nin özetini göremez
  assert.equal((await as(d, C, `select * from social_profiles where id in ($1, $2)`, [A, B])).rows.length, 0);
  // Her iki taraf da silebilir
  await as(d, B, `delete from friendships where id = $1`, [id]);
  assert.equal((await d.query(`select count(*)::int as n from friendships`)).rows[0].n, 0);
});

test('reddedilen istek isteyene bekliyor görünür, reddedene hiç görünmez', async () => {
  const d = await db();
  const id = (await as(d, A, `insert into friendships (requester_id, addressee_id) values ($1, $2) returning id`, [A, B])).rows[0].id;
  await as(d, B, `update friendships set status = 'rejected' where id = $1`, [id]);
  assert.equal((await as(d, A, `select status from my_friendships()`)).rows[0].status, 'pending');
  assert.equal((await as(d, B, `select * from my_friendships()`)).rows.length, 0);
});

test('dürtme: yalnızca arkadaşa, günde bir; okundu işaretini yalnızca alıcı koyar', async () => {
  const d = await db();
  const id = (await as(d, A, `insert into friendships (requester_id, addressee_id) values ($1, $2) returning id`, [A, B])).rows[0].id;
  // Arkadaş değilken dürtme yok
  await fails(as(d, A, `insert into friend_nudges (sender_id, receiver_id, message_key) values ($1, $2, 'dont_break')`, [A, B]));
  await as(d, B, `update friendships set status = 'accepted' where id = $1`, [id]);
  await as(d, A, `insert into friend_nudges (sender_id, receiver_id, message_key) values ($1, $2, 'dont_break')`, [A, B]);
  await fails(as(d, A, `insert into friend_nudges (sender_id, receiver_id, message_key) values ($1, $2, 'keep_going')`, [A, B]));
  await fails(as(d, B, `insert into friend_nudges (sender_id, receiver_id, message_key) values ($1, $2, 'serbest metin')`, [B, A]));
  await fails(as(d, C, `insert into friend_nudges (sender_id, receiver_id, message_key) values ($1, $2, 'dont_break')`, [C, A]));
  await fails(as(d, A, `insert into friend_nudges (sender_id, receiver_id, message_key, nudge_date) values ($1, $2, 'dont_break', current_date + 5)`, [A, B]));
  // Gönderen okundu yapamaz; alıcı yapar, mesajı değiştiremez
  await as(d, A, `update friend_nudges set is_read = true`);
  assert.equal((await d.query(`select is_read from friend_nudges`)).rows[0].is_read, false);
  await as(d, B, `update friend_nudges set is_read = true, message_key = 'keep_going'`);
  const n = (await d.query(`select is_read, message_key from friend_nudges`)).rows[0];
  assert.deepEqual([n.is_read, n.message_key], [true, 'dont_break']);
  assert.equal((await as(d, C, `select * from friend_nudges`)).rows.length, 0);
  // Bildirim damgasını kullanıcı koyamaz/silemez; sunucu (oturumsuz) koyar
  await as(d, B, `update friend_nudges set pushed_at = now()`);
  assert.equal((await d.query(`select pushed_at from friend_nudges`)).rows[0].pushed_at, null);
  await d.query(`update friend_nudges set pushed_at = now()`);
  assert.notEqual((await d.query(`select pushed_at from friend_nudges`)).rows[0].pushed_at, null);
});

test('push abonelikleri: herkes yalnızca kendininkini görür; cihaz başka hesaba geçebilir', async () => {
  const d = await db();
  await as(d, A, `select save_push_subscription('https://push.example/1', 'k', 'a', 'iOS PWA')`);
  assert.equal((await as(d, A, `select * from push_subscriptions`)).rows.length, 1);
  assert.equal((await as(d, B, `select * from push_subscriptions`)).rows.length, 0);
  await fails(as(d, B, `insert into push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://push.example/2', 'k', 'a')`, [A]));
  // Aynı cihazda B oturum açtı: abonelik B'ye geçer
  await as(d, B, `select save_push_subscription('https://push.example/1', 'k2', 'a2', 'Desktop')`);
  assert.equal((await as(d, A, `select * from push_subscriptions`)).rows.length, 0);
  assert.equal((await as(d, B, `select * from push_subscriptions`)).rows.length, 1);
});

test('akşam hatırlatma sütunları varsayılanla gelir', async () => {
  const d = await db();
  const r = (await d.query(`select evening_reminder_enabled, last_reminder_sent_date from profiles where id = $1`, [A])).rows[0];
  assert.deepEqual([r.evening_reminder_enabled, r.last_reminder_sent_date], [true, null]);
  await as(d, A, `update profiles set evening_reminder_enabled = false where id = $1`, [A]);
  await as(d, B, `update profiles set evening_reminder_enabled = false where id = $1`, [A]);
  assert.equal((await d.query(`select evening_reminder_enabled from profiles where id = $1`, [A])).rows[0].evening_reminder_enabled, false);
});
