// Siri / Kestirmeler ile sesli görev: zaman aralığı kuralları + api/siri-task.ts uçtan uca (sahte Supabase ve sahte Claude).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildPlan, hasAlarmWord, spokenDay, toReply, zoneNow } from '../src/shared/siri.ts';

const NOW = { date: '2026-12-02', time: '14:20', hour: 14, weekday: 'çarşamba', offset: '+03:00' };
const P = (o) => ({ action: 'task', category: 'todo', startTime: null, durationMinutes: null, ...o });
const plan = (o, text = '', now = NOW) => buildPlan(P(o), text, now);

test('İstanbul saati: tarih, saat, gün adı ve +03:00', () => {
  const z = zoneNow(new Date('2026-12-02T20:30:00Z'));
  assert.deepEqual(z, { date: '2026-12-02', time: '23:30', hour: 23, weekday: 'çarşamba', offset: '+03:00' });
  assert.equal(zoneNow(new Date('2026-12-02T21:05:00Z')).date, '2026-12-03'); // gece yarısından sonra ertesi gün
});

test('görev: yarın 15:00, 1 saat → yanıt tam olarak istenen alanlar', () => {
  const r = plan({ title: 'Tasarım çalışması', date: '2026-12-03', startTime: '15:00', durationMinutes: 60 }, "yarın saat 15'te 1 saat tasarım çalışması");
  assert.equal(r.ok, true);
  assert.deepEqual(toReply(r.plan), {
    action: 'task',
    title: 'Tasarım çalışması',
    date: '2026-12-03',
    startTime: '15:00',
    endTime: '16:00',
    isoStart: '2026-12-03T15:00:00+03:00',
    isoEnd: '2026-12-03T16:00:00+03:00',
    reply: "Tamamdır, Tasarım çalışması yarın 15:00 ile 16:00 arası takvime ve Zinciri Kırma'ya eklendi.",
  });
});

test('alarm: yarın 08:00, 5 dk blok, sesli onay', () => {
  const r = plan({ action: 'alarm', title: 'Spor', date: '2026-12-03', startTime: '08:00' }, "yarın sabah 8'e spor için alarm kur");
  assert.deepEqual(toReply(r.plan), {
    action: 'alarm',
    title: 'Spor',
    date: '2026-12-03',
    startTime: '08:00',
    endTime: '08:05',
    isoStart: '2026-12-03T08:00:00+03:00',
    isoEnd: '2026-12-03T08:05:00+03:00',
    reply: "Tamamdır, yarın 08:00 için Spor alarmı kuruldu ve Zinciri Kırma'ya işlendi.",
  });
  assert.equal(r.plan.category, 'todo');
});

test('alarm kuralı: "alarm"/"uyandır" model yanılsa da alarm; "kaldır" modele bırakılır', () => {
  assert.equal(hasAlarmWord('Yarın 7de ALARM kur'), true);
  assert.equal(hasAlarmWord('beni 6 da uyandır'), true);
  assert.equal(hasAlarmWord('şu görevi kaldır'), false);
  const forced = plan({ action: 'task', category: 'call', title: 'Uyanma', date: '2026-12-03', startTime: '07:00' }, 'yarın 7de uyandır');
  assert.deepEqual([forced.plan.action, forced.plan.category], ['alarm', 'todo']);
  const model = plan({ action: 'alarm', title: 'Uyanma', date: '2026-12-03', startTime: '07:00' }, "beni yarın 7'de kaldır");
  assert.equal(model.plan.action, 'alarm');
});

test('alarm: saat yoksa kurulmaz; geçmiş saat ertesi güne; 24 saatten uzaksa takvim görevi olur', () => {
  assert.deepEqual(plan({ action: 'alarm', title: 'Spor', date: '2026-12-03' }, 'alarm kur'), { ok: false, reason: 'alarm_no_time' });
  const past = plan({ action: 'alarm', title: 'Uyanma', date: '2026-12-02', startTime: '08:00' }, "8'de alarm");
  assert.deepEqual([past.plan.action, past.plan.date, past.plan.isoStart], ['alarm', '2026-12-03', '2026-12-03T08:00:00+03:00']);
  const later = plan({ action: 'alarm', title: 'Kahve', date: '2026-12-02', startTime: '16:00' }, "16'da alarm");
  assert.equal(later.plan.date, '2026-12-02');
  const far = plan({ action: 'alarm', title: 'Jüri', date: '2026-12-05', startTime: '08:00' }, "cumartesi 8'de alarm kur");
  assert.deepEqual([far.plan.action, far.plan.alarmTooFar, far.plan.endTime], ['task', true, '08:05']);
  assert.match(far.plan.reply, /^iPhone alarmı en fazla 24 saat.*5 Aralık Cumartesi 08:00/);
});

test('varsayılanlar: süre 30 dk, saat yoksa bir sonraki tam saat; kategori korunur', () => {
  const s = plan({ category: 'call', title: '  Annemi   ara ', date: '2026-12-02' }).plan;
  assert.deepEqual([s.title, s.startTime, s.endTime, s.durationMinutes, s.category], ['Annemi ara', '15:00', '15:30', 30, 'call']);
  assert.match(s.reply, /bugün 15:00 ile 15:30/);
  const late = plan({ title: 'Kitap', date: '2026-12-02' }, '', { ...NOW, time: '23:40', hour: 23 }).plan;
  assert.deepEqual([late.date, late.startTime, late.isoStart], ['2026-12-03', '00:00', '2026-12-03T00:00:00+03:00']);
  assert.equal(plan({ category: 'bilinmeyen', title: 'X', date: '2026-12-02' }).plan.category, 'todo');
});

test('gece yarısını geçen bitiş ertesi güne yazılır; geçersiz alanlar düzeltilir', () => {
  const s = plan({ title: 'Film', date: '2026-12-31', startTime: '23:30', durationMinutes: 90 }).plan;
  assert.deepEqual([s.endTime, s.isoEnd], ['01:00', '2027-01-01T01:00:00+03:00']);
  const bad = plan({ title: 'X', date: '2026-02-30', startTime: '25:00', durationMinutes: -5 }).plan;
  assert.deepEqual([bad.date, bad.startTime, bad.durationMinutes], ['2026-12-02', '15:00', 30]);
  assert.equal(plan({ title: 'Uzun', date: '2026-12-02', startTime: '08:00', durationMinutes: 5000 }).plan.durationMinutes, 720);
  assert.deepEqual(plan({ title: '   ', date: '2026-12-02' }), { ok: false, reason: 'no_title' });
});

test('sesli gün adı', () => {
  assert.deepEqual(['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07'].map((d) => spokenDay(d, NOW)), ['bugün', 'yarın', 'öbür gün', '7 Aralık Pazartesi']);
});

// ── Uç nokta ────────────────────────────────────────────────────────────────
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'node_modules', '.cache', 'siri-test');
const KEY = 'siri-test-anahtari-0123456789';
const USER = { id: '33333333-3333-4333-8333-333333333333', email: 'Ad@Ornek.test', aud: 'authenticated' };
const ZK = 'zk_' + 'c'.repeat(43);
const PUB = 'zk_' + 'd'.repeat(43);
const NEW = '55555555-5555-4555-8555-555555555555';
const sha = (k) => createHash('sha256').update(k).digest('hex');
const PEOPLE = [
  { id: 'baska', email: 'baska@ornek.test', email_confirmed_at: '2026-01-01T00:00:00Z' },
  { ...USER, email_confirmed_at: '2026-01-01T00:00:00Z' },
  { id: NEW, email: 'yeni@ornek.test', email_confirmed_at: '2026-01-01T00:00:00Z' },
];
let keys = [];
let logCount = 0;

let supa, claude, api, apiUrl;
let writes = [];
let claudeCalls = [];
let claudeReply;
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));
const read = (req) => new Promise((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b)); });
const reply = (obj, extra = {}) => ({
  id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', stop_sequence: null,
  content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: JSON.stringify(obj), citations: null }],
  usage: { input_tokens: 10, output_tokens: 5 }, ...extra,
});

before(async () => {
  rmSync(out, { recursive: true, force: true });
  execFileSync(process.execPath, [
    path.join(root, 'node_modules/typescript/bin/tsc'), '--ignoreConfig', 'api/siri-task.ts', '--outDir', out, '--rootDir', '.', '--module', 'node16',
    '--moduleResolution', 'node16', '--target', 'es2022', '--skipLibCheck', '--types', 'node', '--strict', '--esModuleInterop',
  ], { cwd: root, stdio: 'pipe' });

  supa = createServer(async (req, res) => {
    const body = await read(req);
    const u = new URL(req.url, 'http://x');
    res.setHeader('Content-Type', 'application/json');
    if (u.pathname.endsWith('/auth/v1/admin/users')) return res.end(JSON.stringify({ users: [{ id: 'baska', email: 'baska@ornek.test' }, USER], aud: 'authenticated' }));
    if (u.pathname.includes('/auth/v1/admin/users/')) return res.end(JSON.stringify(PEOPLE.find((p) => p.id === u.pathname.split('/').pop()) ?? {}));
    const table = u.pathname.split('/').pop();
    writes.push({ method: req.method, table, q: u.searchParams, prefer: req.headers.prefer, body: body ? JSON.parse(body) : null });
    if (table === 'ingest_keys' && req.method === 'GET') {
      const h = (u.searchParams.get('key_hash') ?? '').slice(3);
      return res.end(JSON.stringify(keys.filter((k) => k.key_hash === h && !k.revoked_at).map(({ id, user_id }) => ({ id, user_id }))));
    }
    if (table === 'ingest_logs' && req.method === 'HEAD') { res.setHeader('Content-Range', `0-0/${logCount}`); return res.end(); }
    if (table === 'ingest_logs' && req.method === 'POST') { res.statusCode = 201; return res.end((req.headers.accept ?? '').includes('vnd.pgrst.object') ? '{"id":"log1"}' : '[{"id":"log1"}]'); }
    res.statusCode = 201;
    res.end('[]');
  });
  claude = createServer(async (req, res) => {
    const body = JSON.parse(await read(req));
    claudeCalls.push({ body, url: req.url, beta: req.headers['anthropic-beta'] });
    const { status = 200, json } = claudeReply(body);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(json));
  });
  process.env.EXPO_PUBLIC_SUPABASE_URL = await listen(supa);
  process.env.SUPABASE_SECRET_KEY = 'test-secret';
  process.env.ANTHROPIC_BASE_URL = await listen(claude);
  const mod = createRequire(import.meta.url)(path.join(out, 'api', 'siri-task.js'));
  const handler = mod.default?.default ?? mod.default;
  api = createServer(async (req, res) => {
    const body = await read(req);
    req.body = (req.headers['content-type'] ?? '').includes('json') && body ? JSON.parse(body) : body || undefined;
    void handler(req, res);
  });
  apiUrl = await listen(api);
});
after(() => {
  for (const s of [supa, claude, api]) { s?.close(); s?.closeAllConnections(); }
});
beforeEach(() => {
  writes = [];
  claudeCalls = [];
  claudeReply = () => ({ json: reply({ action: 'task', category: 'todo', title: 'Spor', date: '2026-12-03', startTime: '15:00', durationMinutes: 60 }) });
  process.env.ANTHROPIC_API_KEY = 'test-key';
  process.env.SIRI_SECRET_KEY = KEY;
  process.env.COACH_ALLOWED_EMAILS = 'ad@ornek.test';
  delete process.env.SIRI_USER_EMAIL;
  delete process.env.SIRI_PUBLIC_LIMIT;
  keys = [{ id: 'k1', user_id: USER.id, key_hash: sha(ZK) }, { id: 'k2', user_id: NEW, key_hash: sha(PUB) }];
  logCount = 1;
});

async function call(body, { key = KEY, method = 'POST', type = 'application/json' } = {}) {
  const r = await fetch(apiUrl, {
    method,
    headers: { 'Content-Type': type, ...(key ? { 'x-api-key': key } : {}) },
    body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
  return { status: r.status, json: await r.json(), cache: r.headers.get('cache-control') };
}

test('anahtar yoksa ya da yanlışsa, kurulum eksikse Claude çağrılmaz, görev yazılmaz', async () => {
  assert.equal((await call({}, { method: 'GET' })).status, 405);
  assert.equal((await call({ text: 'spor' }, { key: null })).status, 401);
  assert.equal((await call({ text: 'spor' }, { key: 'yanlis' })).status, 401);
  assert.equal((await call({ text: 'spor' }, { key: KEY.slice(0, -1) })).status, 401);
  // Kısa ortak anahtar hiç kabul edilmez
  process.env.SIRI_SECRET_KEY = 'kisa';
  assert.equal((await call({ text: 'spor' }, { key: 'kisa' })).status, 401);
  process.env.SIRI_SECRET_KEY = KEY;
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal((await call({ text: 'spor' })).status, 503);
  assert.deepEqual([claudeCalls.length, writes.length], [0, 0]);
});

test('kişiye özel anahtar: sahibinin hesabına yazar, uygulama sahibi sınırsız; iptal ya da silinen ortak anahtar çalışmaz', async () => {
  delete process.env.SIRI_SECRET_KEY;
  const r = await call({ text: 'yarın spor' }, { key: ZK });
  assert.equal(r.status, 200);
  assert.equal(writes.find((x) => x.table === 'tasks').body.user_id, USER.id);
  assert.equal(writes.filter((x) => x.table === 'ingest_logs').length, 0);
  assert.equal((await call({ text: 'yarın spor' })).status, 401);
  keys[0].revoked_at = '2026-12-05T08:00:00Z';
  assert.equal((await call({ text: 'yarın spor' }, { key: ZK })).status, 401);
  assert.equal(claudeCalls.length, 1);
});

test('diğer hesaplar: 24 saatte 10 istek; aşınca Claude çağrılmaz, ayrılan yer kapanır', async () => {
  logCount = 10;
  const ok = await call({ text: 'yarın spor' }, { key: PUB });
  assert.equal(ok.status, 200);
  const log = writes.find((x) => x.table === 'ingest_logs' && x.method === 'POST').body;
  assert.deepEqual([log.user_id, log.key_id, log.source, log.raw_text, log.status], [NEW, 'k2', 'siri', '', 'partial']);
  assert.equal(writes.filter((x) => x.table === 'ingest_logs' && x.method === 'PATCH').at(-1).body.status, 'ok');
  assert.equal(writes.find((x) => x.table === 'tasks').body.user_id, NEW);

  writes = [];
  logCount = 11;
  const over = await call({ text: 'yarın spor' }, { key: PUB });
  assert.equal(over.status, 429);
  assert.equal(over.json.action, 'error');
  assert.match(over.json.reply, /hakkın doldu .10./);
  assert.equal(claudeCalls.length, 1);
  assert.equal(writes.find((x) => x.table === 'ingest_logs' && x.method === 'PATCH').body.status, 'failed');
  assert.equal(writes.filter((x) => x.table === 'tasks').length, 0);

  process.env.SIRI_PUBLIC_LIMIT = '12';
  assert.equal((await call({ text: 'yarın spor' }, { key: PUB })).status, 200);
});

test('diğer hesap: Claude hata verirse hak geri verilir', async () => {
  claudeReply = () => ({ status: 500, json: { type: 'error', error: { type: 'api_error', message: 'x' } } });
  assert.notEqual((await call({ text: 'yarın spor' }, { key: PUB })).status, 200);
  assert.equal(writes.filter((x) => x.table === 'ingest_logs' && x.method === 'PATCH').at(-1).body.status, 'failed');
});

test('geçersiz gövde reddedilir', async () => {
  for (const b of [{}, { text: '' }, { text: 42 }, { text: 'a'.repeat(501) }]) assert.equal((await call(b)).status, 400, JSON.stringify(b));
  assert.equal(claudeCalls.length, 0);
});

test('örnek cümle: Claude ayrıştırır, görev yazılır, Kestirmeler JSON alır', async () => {
  const r = await call({ text: "yarın saat 15:00'te 1 saat spor yapıcaz" });
  assert.equal(r.status, 200);
  assert.equal(r.cache, 'no-store');
  assert.deepEqual(Object.keys(r.json), ['action', 'title', 'date', 'startTime', 'endTime', 'isoStart', 'isoEnd', 'reply']);
  assert.deepEqual(r.json.action === 'task' && [r.json.title, r.json.isoStart, r.json.isoEnd], ['Spor', '2026-12-03T15:00:00+03:00', '2026-12-03T16:00:00+03:00']);
  assert.match(r.json.reply, /^Tamamdır, Spor .* 15:00 ile 16:00 arası takvime ve Zinciri Kırma'ya eklendi\.$/);
  // Claude isteği: model, yapılandırılmış çıktı, düşük efor, yedek model, şimdiki zaman ve etiketli cümle
  const c = claudeCalls[0];
  assert.equal(c.body.model, 'claude-opus-5-5');
  assert.equal(c.body.output_config.format.type, 'json_schema');
  assert.equal(c.body.output_config.effort, 'low');
  assert.equal(c.body.fallbacks, 'default');
  assert.match(c.beta, /server-side-fallback-2026-07-01/);
  assert.match(c.body.messages[0].content, /Türkiye saati\): \d{4}-\d{2}-\d{2} \S+, saat \d{2}:\d{2}/);
  assert.match(c.body.messages[0].content, /<cumle>yarın saat 15:00'te 1 saat spor yapıcaz<\/cumle>/);
  // Görev: kullanıcının hesabına, takvim ve günlük liste alanlarıyla
  const w = writes.find((x) => x.table === 'tasks');
  assert.equal(w.method, 'POST');
  assert.match(w.prefer, /resolution=ignore-duplicates/);
  assert.deepEqual(
    [w.body.user_id, w.body.title, w.body.category, w.body.plan_date, w.body.due_time, w.body.est_minutes, w.body.status, w.body.source, w.body.source_ref],
    [USER.id, 'Spor', 'todo', '2026-12-03', '15:00', 60, 'pending', 'ingest', 'siri'],
  );
  assert.match(w.body.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('kopyala-yapıştır toleransı: anahtar ve alan adındaki boşluk/büyük harf', async () => {
  assert.equal((await call({ Text: 'yarın spor' }, { key: `${KEY} ` })).status, 200);
  assert.equal((await call({ 'metin ': 'yarın spor' }, { key: ` ${KEY}` })).status, 200);
  assert.equal((await call({ baska: 'yarın spor' })).status, 400);
  // Yedek: anahtar adreste
  const viaQuery = await fetch(`${apiUrl}/?key=${KEY}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'yarın spor' }) });
  assert.equal(viaQuery.status, 200);
  const wrongQuery = await fetch(`${apiUrl}/?key=yanlis`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'yarın spor' }) });
  assert.equal(wrongQuery.status, 401);
});

test('aynı cümle yeniden gelirse aynı kimlik (çift görev açılmaz); düz metin gövde de olur', async () => {
  await call({ text: 'yarın spor' });
  await call('yarın spor', { type: 'text/plain' });
  const ids = writes.filter((x) => x.table === 'tasks').map((x) => x.body.id);
  assert.equal(ids.length, 2);
  assert.equal(ids[0], ids[1]);
});

test('saat ve süre söylenmezse varsayılanlar; hesap SIRI_USER_EMAIL ile seçilir', async () => {
  process.env.SIRI_USER_EMAIL = 'baska@ornek.test';
  claudeReply = () => ({ json: reply({ action: 'task', category: 'call', title: 'Annemi ara', date: '2026-12-10', startTime: null, durationMinutes: null }) });
  const r = await call({ text: 'haftaya annemi ara' });
  assert.equal(r.status, 200);
  assert.match(r.json.startTime, /^\d{2}:00$/);
  const w = writes.find((x) => x.table === 'tasks').body;
  assert.deepEqual([w.user_id, w.category, w.est_minutes, w.due_date], ['baska', 'call', 30, null]);
});

test('alarm: tasks tablosuna "⏰" görevi olarak yazılır, yanıt action "alarm"', async () => {
  // iPhone alarmı en fazla 24 saat sonrasına kurulur: gece 08:00'den önce çalışırsa "yarın 08:00" bu sınırı aşar ve
  // doğru olarak takvime düşer. Test saatten bağımsız olsun diye sıradaki 08:00 seçilir.
  const now = zoneNow(new Date());
  const tomorrow = now.time < '08:00' ? now.date : zoneNow(new Date(Date.now() + 86_400_000)).date;
  claudeReply = () => ({ json: reply({ action: 'alarm', category: 'todo', title: 'Spor', date: tomorrow, startTime: '08:00', durationMinutes: null }) });
  const r = await call({ text: "yarın sabah 8'e spor için alarm kur" });
  assert.equal(r.status, 200);
  assert.deepEqual([r.json.action, r.json.title, r.json.startTime, r.json.endTime], ['alarm', 'Spor', '08:00', '08:05']);
  assert.match(r.json.reply, /08:00 için Spor alarmı kuruldu/);
  const w = writes.find((x) => x.table === 'tasks').body;
  assert.deepEqual([w.title, w.due_time, w.est_minutes, w.source_ref, w.plan_date], ['⏰ Spor', '08:00', 5, 'siri-alarm', tomorrow]);
});

test('proje: teslim tarihi de yazılır; saatsiz alarm reddedilir ve hata seslendirilebilir', async () => {
  claudeReply = () => ({ json: reply({ action: 'task', category: 'project', title: 'Jüri sunumu', date: '2026-12-09', startTime: '10:00', durationMinutes: null }) });
  await call({ text: '9 aralık 10da jüri sunumu' });
  assert.equal(writes.find((x) => x.table === 'tasks').body.due_date, '2026-12-09');
  writes = [];
  claudeReply = () => ({ json: reply({ action: 'alarm', category: 'todo', title: 'Uyanma', date: '2026-12-09', startTime: null, durationMinutes: null }) });
  const r = await call({ text: 'alarm kur' });
  assert.equal(r.status, 422);
  assert.equal(r.json.action, 'error');
  assert.match(r.json.reply, /saat söylemedin/);
  assert.equal(writes.length, 0);
});

test('Claude reddederse, bozuk yanıt verirse ya da hata dönerse görev yazılmaz', async () => {
  claudeReply = () => ({ json: reply({}, { stop_reason: 'refusal', content: [] }) });
  assert.equal((await call({ text: 'x' })).status, 422);
  claudeReply = () => ({ json: { ...reply({}), content: [{ type: 'text', text: 'bozuk', citations: null }] } });
  assert.equal((await call({ text: 'x' })).status, 502);
  claudeReply = () => ({ json: reply({ action: 'task', category: 'todo', title: '  ', date: '2026-12-03', startTime: null, durationMinutes: null }) });
  assert.equal((await call({ text: 'x' })).status, 422);
  claudeReply = () => ({ status: 401, json: { type: 'error', error: { type: 'authentication_error', message: 'bad' } } });
  const r = await call({ text: 'x' });
  assert.equal(r.status, 503);
  assert.doesNotMatch(JSON.stringify(r.json), /test-key/);
  assert.equal(writes.filter((x) => x.table === 'tasks').length, 0);
});
