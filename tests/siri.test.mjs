// Siri / Kestirmeler ile sesli görev: zaman aralığı kuralları + api/siri-task.ts uçtan uca (sahte Supabase ve sahte Claude).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildSlot, zoneNow } from '../src/shared/siri.ts';

const NOW = { date: '2026-12-02', time: '14:20', hour: 14, weekday: 'çarşamba', offset: '+03:00' };

test('İstanbul saati: tarih, saat, gün adı ve +03:00', () => {
  const z = zoneNow(new Date('2026-12-02T20:30:00Z'));
  assert.deepEqual(z, { date: '2026-12-02', time: '23:30', hour: 23, weekday: 'çarşamba', offset: '+03:00' });
  assert.equal(zoneNow(new Date('2026-12-02T21:05:00Z')).date, '2026-12-03'); // gece yarısından sonra ertesi gün
});

test('örnek cümle: yarın 15:00, 1 saat', () => {
  assert.deepEqual(buildSlot({ title: 'Spor', date: '2026-12-03', startTime: '15:00', durationMinutes: 60 }, NOW), {
    title: 'Spor',
    date: '2026-12-03',
    startTime: '15:00',
    endTime: '16:00',
    isoStart: '2026-12-03T15:00:00+03:00',
    isoEnd: '2026-12-03T16:00:00+03:00',
    durationMinutes: 60,
  });
});

test('varsayılanlar: süre 30 dk, saat yoksa bir sonraki tam saat', () => {
  const s = buildSlot({ title: '  Annemi   ara ', date: '2026-12-02', startTime: null, durationMinutes: null }, NOW);
  assert.deepEqual([s.title, s.startTime, s.endTime, s.durationMinutes], ['Annemi ara', '15:00', '15:30', 30]);
  // 23:40'ta saat söylenmezse ertesi gün 00:00
  const late = buildSlot({ title: 'Kitap', date: '2026-12-02', startTime: null, durationMinutes: null }, { ...NOW, time: '23:40', hour: 23 });
  assert.deepEqual([late.date, late.startTime, late.isoStart], ['2026-12-03', '00:00', '2026-12-03T00:00:00+03:00']);
});

test('gece yarısını geçen bitiş ertesi güne yazılır; geçersiz alanlar düzeltilir', () => {
  const s = buildSlot({ title: 'Film', date: '2026-12-31', startTime: '23:30', durationMinutes: 90 }, NOW);
  assert.deepEqual([s.endTime, s.isoEnd], ['01:00', '2027-01-01T01:00:00+03:00']);
  const bad = buildSlot({ title: 'X', date: '2026-02-30', startTime: '25:00', durationMinutes: -5 }, NOW);
  assert.deepEqual([bad.date, bad.startTime, bad.durationMinutes], ['2026-12-02', '15:00', 30]);
  assert.equal(buildSlot({ title: 'Uzun', date: '2026-12-02', startTime: '08:00', durationMinutes: 5000 }, NOW).durationMinutes, 720);
  assert.equal(buildSlot({ title: '   ', date: '2026-12-02', startTime: null, durationMinutes: null }, NOW), null);
});

// ── Uç nokta ────────────────────────────────────────────────────────────────
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'node_modules', '.cache', 'siri-test');
const KEY = 'siri-test-anahtari-0123456789';
const USER = { id: '33333333-3333-4333-8333-333333333333', email: 'Ad@Ornek.test', aud: 'authenticated' };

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
    writes.push({ method: req.method, table: u.pathname.split('/').pop(), q: u.searchParams, prefer: req.headers.prefer, body: body ? JSON.parse(body) : null });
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
  claudeReply = () => ({ json: reply({ title: 'Spor', date: '2026-12-03', startTime: '15:00', durationMinutes: 60 }) });
  process.env.ANTHROPIC_API_KEY = 'test-key';
  process.env.SIRI_SECRET_KEY = KEY;
  process.env.COACH_ALLOWED_EMAILS = 'ad@ornek.test';
  delete process.env.SIRI_USER_EMAIL;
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
  process.env.SIRI_SECRET_KEY = 'kisa';
  assert.equal((await call({ text: 'spor' }, { key: 'kisa' })).status, 503);
  process.env.SIRI_SECRET_KEY = KEY;
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal((await call({ text: 'spor' })).status, 503);
  assert.deepEqual([claudeCalls.length, writes.length], [0, 0]);
});

test('geçersiz gövde reddedilir', async () => {
  for (const b of [{}, { text: '' }, { text: 42 }, { text: 'a'.repeat(501) }]) assert.equal((await call(b)).status, 400, JSON.stringify(b));
  assert.equal(claudeCalls.length, 0);
});

test('örnek cümle: Claude ayrıştırır, görev yazılır, Kestirmeler JSON alır', async () => {
  const r = await call({ text: "yarın saat 15:00'te 1 saat spor yapıcaz" });
  assert.equal(r.status, 200);
  assert.equal(r.cache, 'no-store');
  assert.deepEqual(r.json, {
    title: 'Spor', date: '2026-12-03', startTime: '15:00', endTime: '16:00',
    isoStart: '2026-12-03T15:00:00+03:00', isoEnd: '2026-12-03T16:00:00+03:00', durationMinutes: 60,
  });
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

test('aynı cümle yeniden gelirse aynı kimlik (çift görev açılmaz); düz metin gövde de olur', async () => {
  await call({ text: 'yarın spor' });
  await call('yarın spor', { type: 'text/plain' });
  const ids = writes.filter((x) => x.table === 'tasks').map((x) => x.body.id);
  assert.equal(ids.length, 2);
  assert.equal(ids[0], ids[1]);
});

test('saat ve süre söylenmezse varsayılanlar; hesap SIRI_USER_EMAIL ile seçilir', async () => {
  process.env.SIRI_USER_EMAIL = 'baska@ornek.test';
  claudeReply = () => ({ json: reply({ title: 'Annemi ara', date: '2026-12-10', startTime: null, durationMinutes: null }) });
  const r = await call({ text: 'haftaya annemi ara' });
  assert.equal(r.status, 200);
  assert.equal(r.json.durationMinutes, 30);
  assert.match(r.json.startTime, /^\d{2}:00$/);
  assert.equal(writes.find((x) => x.table === 'tasks').body.user_id, 'baska');
});

test('Claude reddederse, bozuk yanıt verirse ya da hata dönerse görev yazılmaz', async () => {
  claudeReply = () => ({ json: reply({}, { stop_reason: 'refusal', content: [] }) });
  assert.equal((await call({ text: 'x' })).status, 422);
  claudeReply = () => ({ json: { ...reply({}), content: [{ type: 'text', text: 'bozuk', citations: null }] } });
  assert.equal((await call({ text: 'x' })).status, 502);
  claudeReply = () => ({ json: reply({ title: '  ', date: '2026-12-03', startTime: null, durationMinutes: null }) });
  assert.equal((await call({ text: 'x' })).status, 422);
  claudeReply = () => ({ status: 401, json: { type: 'error', error: { type: 'authentication_error', message: 'bad' } } });
  const r = await call({ text: 'x' });
  assert.equal(r.status, 503);
  assert.doesNotMatch(JSON.stringify(r.json), /test-key/);
  assert.equal(writes.filter((x) => x.table === 'tasks').length, 0);
});
