// Sabah kestirmesi: konuşma metni + api/morning.ts uçtan uca (sahte Supabase). Gerçek hizmetlere istek gitmez.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { zoneNow } from '../src/shared/siri.ts';
import { morningSpeech } from '../src/shared/summary.ts';

const base = { date: '2026-12-05', weekday: 'cumartesi', brief: null, tasks: [], classes: [], events: [] };

test('konuşma metni: tarih, brifing, görevler, dersler, takvim', () => {
  const s = morningSpeech({
    ...base,
    brief: { headline: 'Sakin bir gün ☀️', body: '- **Önce** spor\n- Sonra fatura' },
    tasks: [{ title: 'Su iç', time: '08:00' }, { title: 'Spor 💪', time: '09:00' }, { title: 'Fatura öde', time: null }],
    classes: [{ title: 'Fizik', time: '13:00' }],
    events: [{ title: 'Toplantı', time: '10:00' }],
  });
  assert.equal(
    s,
    'Günaydın. Bugün 5 Aralık Cumartesi. Sakin bir gün. Önce spor, Sonra fatura. Bugün 3 görevin var: 08:00 Su iç, 09:00 Spor ve Fatura öde. Derslerin: 13:00 Fizik. Takvimde: 10:00 Toplantı.',
  );
});

test('brifing yoksa ve görev yoksa bunu söyler; çok görevde gerisi sayıyla', () => {
  assert.equal(morningSpeech(base), 'Günaydın. Bugün 5 Aralık Cumartesi. Bugünün brifingi henüz yazılmamış. Bugün için bekleyen görevin yok.');
  const many = Array.from({ length: 15 }, (_, i) => ({ title: `G${i + 1}`, time: null }));
  const s = morningSpeech({ ...base, tasks: many });
  assert.match(s, /Bugün 15 görevin var: G1, G2, .*G12 ve 3 görev daha\.$/);
  assert.doesNotMatch(s, /G13/);
  assert.equal(morningSpeech({ ...base, tasks: [{ title: '  ', time: null }, { title: 'Tek', time: null }] }).endsWith('Bugün 1 görevin var: Tek.'), true);
});

// ── Uç nokta ────────────────────────────────────────────────────────────────
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'node_modules', '.cache', 'morning-test');
const KEY = 'sabah-test-anahtari-0123456789';
const ZK = 'zk_' + 'b'.repeat(43);
const USER = { id: '44444444-4444-4444-8444-444444444444', email: 'ad@ornek.test', aud: 'authenticated' };
const today = zoneNow(new Date()).date;
const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();

const task = (title, extra) => ({
  title, category: 'todo', status: 'pending', priority: 'medium', energy_required: 'medium', plan_date: today,
  due_time: null, is_minimum: false, rule_id: null, source_ref: null, ...extra,
});
let tables;
let reads = [];
const fixture = () => ({
  profiles: [{ timezone: 'Europe/Istanbul' }],
  tasks: [
    task('Spor', { due_time: '09:00:00' }),
    task('Kitap', { status: 'done' }),
    task('Fatura öde', { plan_date: yesterday }),
    task('Yarının işi', { plan_date: tomorrow }),
    task('Ders kopyası', { source_ref: 'class:B1', status: 'skipped' }),
  ],
  recurring_rules: [{ id: 'r1', title: 'Su iç', interval_days: 1, anchor_date: '2026-01-01', schedule: null, active: true, due_time: '08:00:00' }],
  briefs: [{ headline: 'Sakin bir gün', body: '- Önce spor\n- Sonra fatura' }],
  calendar_events: [
    { title: 'Toplantı', starts_at: `${today}T07:00:00Z`, ends_at: `${today}T08:00:00Z`, all_day: false },
    { title: 'Yarınki etkinlik', starts_at: `${tomorrow}T07:00:00Z`, ends_at: `${tomorrow}T08:00:00Z`, all_day: false },
  ],
  weekly_blocks: [
    { id: 'B1', weekday, start_time: '11:00:00', end_time: '12:00:00', label: 'İptal ders', valid_from: '2026-01-01', valid_until: null },
    { id: 'B2', weekday, start_time: '13:00:00', end_time: '14:00:00', label: 'Fizik', valid_from: '2026-01-01', valid_until: null },
  ],
});

let supa, api, apiUrl;
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));

before(async () => {
  rmSync(out, { recursive: true, force: true });
  execFileSync(process.execPath, [
    path.join(root, 'node_modules/typescript/bin/tsc'), '--ignoreConfig', 'api/morning.ts', '--outDir', out, '--rootDir', '.', '--module', 'node16',
    '--moduleResolution', 'node16', '--target', 'es2022', '--skipLibCheck', '--types', 'node', '--strict', '--esModuleInterop',
  ], { cwd: root, stdio: 'pipe' });
  supa = createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    res.setHeader('Content-Type', 'application/json');
    if (u.pathname.endsWith('/auth/v1/admin/users')) return res.end(JSON.stringify({ users: [USER], aud: 'authenticated' }));
    const table = u.pathname.split('/').pop();
    reads.push({ method: req.method, table, q: u.searchParams });
    if (req.method !== 'GET') { res.statusCode = 405; return res.end('{}'); }
    if (table === 'ingest_keys') {
      const h = (u.searchParams.get('key_hash') ?? '').slice(3);
      return res.end(JSON.stringify((tables.ingest_keys ?? []).filter((k) => k.key_hash === h && !k.revoked_at).map(({ id, user_id }) => ({ id, user_id }))));
    }
    res.end(JSON.stringify(tables[table] ?? []));
  });
  process.env.EXPO_PUBLIC_SUPABASE_URL = await listen(supa);
  process.env.SUPABASE_SECRET_KEY = 'test-secret';
  const mod = createRequire(import.meta.url)(path.join(out, 'api', 'morning.js'));
  const handler = mod.default?.default ?? mod.default;
  api = createServer((req, res) => void handler(req, res));
  apiUrl = await listen(api);
});
after(() => {
  for (const s of [supa, api]) { s?.close(); s?.closeAllConnections(); }
});
beforeEach(() => {
  tables = fixture();
  reads = [];
  process.env.SIRI_SECRET_KEY = KEY;
  process.env.COACH_ALLOWED_EMAILS = 'ad@ornek.test';
  delete process.env.SIRI_USER_EMAIL;
});

const call = (q = '', { key = KEY, method = 'GET' } = {}) => fetch(`${apiUrl}/api/morning${q}`, { method, headers: key ? { 'x-api-key': key } : {} });

test('anahtar yoksa, yanlışsa ya da kurulum eksikse veri okunmaz', async () => {
  assert.equal((await call('', { key: null })).status, 401);
  assert.equal((await call('', { key: 'yanlis' })).status, 401);
  assert.equal((await call('', { method: 'PUT' })).status, 405);
  // Kısa ortak anahtar hiç kabul edilmez
  process.env.SIRI_SECRET_KEY = 'kisa';
  assert.equal((await call('', { key: 'kisa' })).status, 401);
  const secret = process.env.SUPABASE_SECRET_KEY;
  delete process.env.SUPABASE_SECRET_KEY;
  assert.equal((await call('', { key: ZK })).status, 503);
  process.env.SUPABASE_SECRET_KEY = secret;
  assert.equal(reads.length, 0);
});

test('kişiye özel anahtar: sahibinin günü okunur; iptal edilen anahtar ve silinen ortak anahtar çalışmaz', async () => {
  tables.ingest_keys = [{ id: 'k1', user_id: USER.id, key_hash: createHash('sha256').update(ZK).digest('hex'), revoked_at: null }];
  delete process.env.SIRI_SECRET_KEY;
  const r = await call('', { key: ZK });
  assert.equal(r.status, 200);
  assert.equal(reads.find((x) => x.table === 'profiles').q.get('id'), `eq.${USER.id}`);
  assert.ok(reads.filter((x) => x.table === 'tasks').every((x) => x.q.get('user_id') === `eq.${USER.id}`));
  // Başlık yerine ?key= ve Bearer da olur
  assert.equal((await call(`?key=${ZK}`, { key: null })).status, 200);
  assert.equal((await fetch(`${apiUrl}/api/morning`, { headers: { Authorization: `Bearer ${ZK}` } })).status, 200);
  // Eski ortak anahtar SIRI_SECRET_KEY silinince kapanır
  assert.equal((await call('')).status, 401);
  tables.ingest_keys[0].revoked_at = '2026-12-05T08:00:00Z';
  assert.equal((await call('', { key: ZK })).status, 401);
});

test('seri: dünden geriye sağlam günler söylenir, son kırık günden öncesi sayılmaz', async () => {
  const day = (n) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
  tables.chain_days = [
    { day: day(1), status: 'full', earned_points: 5, target_points: 5 },
    { day: day(2), status: 'frozen', earned_points: 0, target_points: 5 },
    { day: day(3), status: 'full', earned_points: 5, target_points: 5 },
    { day: day(4), status: 'broken', earned_points: 0, target_points: 5 },
    { day: day(5), status: 'full', earned_points: 5, target_points: 5 },
  ];
  const j = await (await call()).json();
  assert.equal(j.streak, 2);
  assert.match(j.speech, /^Günaydın\. Bugün \d{1,2} \S+ \S+\. Zincirin 2 gündür sağlam\. Sakin bir gün\./);
  assert.equal(reads.find((x) => x.table === 'chain_days').q.get('user_id'), `eq.${USER.id}`);
});

test('brifingin kendi selamı tekrarlanmaz', async () => {
  tables.briefs = [{ headline: 'Günaydın Kerem!', body: 'Bugün sakin.' }];
  const s = await (await call('?format=text')).text();
  assert.equal((s.match(/Günaydın/g) ?? []).length, 1);
  assert.match(s, /^Günaydın\. Bugün \d{1,2} \S+ \S+\. Bugün sakin\./);
});

test('uygulama açılmamış olsa bile: brifing, bekleyen + devreden + sabit görevler, dersler ve takvim', async () => {
  const r = await call();
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const j = await r.json();
  assert.equal(j.date, today);
  assert.deepEqual(j.brief, { headline: 'Sakin bir gün', body: '- Önce spor\n- Sonra fatura' });
  assert.deepEqual(j.tasks, [{ title: 'Su iç', time: '08:00' }, { title: 'Spor', time: '09:00' }, { title: 'Fatura öde', time: null }]);
  assert.deepEqual(j.classes, [{ title: 'Fizik', time: '13:00' }]);
  assert.deepEqual(j.events, [{ title: 'Toplantı', time: '10:00' }]);
  assert.match(j.speech, /^Günaydın\. Bugün \d{1,2} \S+ \S+\. Sakin bir gün\. Önce spor, Sonra fatura\. Bugün 3 görevin var: 08:00 Su iç, 09:00 Spor ve Fatura öde\. Derslerin: 13:00 Fizik\. Takvimde: 10:00 Toplantı\.$/);
  // Yalnızca okuma; brifing bugünün tarihiyle istenir
  assert.ok(reads.every((x) => x.method === 'GET'));
  assert.equal(reads.find((x) => x.table === 'briefs').q.get('day'), `eq.${today}`);
});

test('?format=text yalnızca konuşma metnini düz metin döndürür', async () => {
  tables.briefs = [];
  const r = await call('?format=text');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^text\/plain/);
  const s = await r.text();
  assert.match(s, /^Günaydın\..*Bugünün brifingi henüz yazılmamış\. Bugün 3 görevin var:/);
});

test('anahtar başlık yerine ?key= ile de gelebilir; görünmez karakterler atılır', async () => {
  assert.equal((await call(`?format=text&key=${KEY}`, { key: null })).status, 200);
  assert.equal((await call(`?key=${encodeURIComponent(`${KEY}​`)}`, { key: null })).status, 200);
  assert.equal((await call('?key=yanlis', { key: null })).status, 401);
});

test('hesap bulunamazsa anlaşılır hata', async () => {
  process.env.SIRI_USER_EMAIL = 'yok@ornek.test';
  const r = await call();
  assert.equal(r.status, 503);
  assert.match((await r.json()).error, /Hesap bulunamadı/);
});
