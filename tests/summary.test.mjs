// Görev özeti: içerik + api/summary.ts uçtan uca (sahte Supabase ve sahte JSONBin; gerçek hizmete istek gitmez)
// + istemci gönderimi (sahte fetch).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire, registerHooks } from 'node:module';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { buildSummary, nearestDeadline, MAX_BRIEF, MAX_TASKS, MAX_TITLE, spokenBrief } from '../src/shared/summary.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'node_modules', '.cache', 'summary-test');
const WALLET = { balance: 69, character: 'Kor', inventory: ['Kıvıl'], activeMainCat: 'erkek', repairedChainStatus: 'saglam', characterMultipliers: { Kıvıl: 1.1 }, characterInterestTags: { Kıvıl: 'Spor' }, customTimerMinutes: 25, deadlineDate: '2026-12-20' };
const T = (title, planDate, status = 'pending', extra = {}) => ({ title, planDate, status, ...extra });

test('özet: yalnızca bekleyenler; bugün, ileri günler, Sonra sırasıyla', () => {
  const s = buildSummary(14, 'Merhaba.', [
    T('Sonra', null), T('Yarın', '2026-12-02'), T(' Bugün ', '2026-12-01'), T('Bitti', '2026-12-01', 'done'),
    T('Atlandı', '2026-12-01', 'skipped'), T('Gizli', '2026-12-01', 'pending', { hiddenAt: 'x' }), T('Kaçan ders', '2026-11-30'), T('  ', null),
  ], '2026-12-01', WALLET);
  assert.deepEqual(s, { streakDays: 14, brief: 'Merhaba.', tasks: ['Bugün', 'Yarın', 'Sonra'], ...WALLET });
  const big = buildSummary(0, '', Array.from({ length: 500 }, () => T('a'.repeat(999), null)), '2026-12-01', WALLET);
  assert.equal(big.tasks.length, MAX_TASKS);
  assert.equal(big.tasks[0].length, MAX_TITLE);
});

test('teslim tarihi: en yakın açık proje', () => {
  const p = (dueDate, status = 'pending', category = 'project') => ({ category, status, dueDate });
  assert.equal(nearestDeadline([p('2026-12-20'), p('2026-12-05'), p('2026-12-01', 'done'), p('2026-12-02', 'pending', 'shopping')], '2026-12-03'), '2026-12-05');
  assert.equal(nearestDeadline([p('2026-11-01'), p('2026-11-09')], '2026-12-03'), '2026-11-09');
  assert.equal(nearestDeadline([p(undefined)], '2026-12-03'), null);
});

test('brifing: başlık ve ayrıntı tek temiz konuşma metni olur', () => {
  assert.equal(spokenBrief(null), '');
  assert.equal(
    spokenBrief({ headline: 'Sabah tamamen senin', body: '## Gün\n\nÖğleden sonra **stüdyo** 🎨\nİlgini bekleyen:\n- Takı\n- [Çizim](https://x.test)\n\nKolay gelsin!' }),
    'Sabah tamamen senin. Gün. Öğleden sonra stüdyo. İlgini bekleyen: Takı, Çizim. Kolay gelsin!',
  );
  assert.equal(spokenBrief({ headline: 'A — b.', body: '3. hafta 09:30-10:00' }), 'A — b. 3. hafta 09:30-10:00');
  assert.equal(spokenBrief({ headline: 'A', body: 'x'.repeat(20_000) }).length, MAX_BRIEF);
});

// ── Sunucu ucu ─────────────────────────────────────────────────────────────
let supa, bin, api, apiUrl, user, binStatus;
let puts = [];
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));
const read = (req) => new Promise((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b)); });

before(async () => {
  rmSync(out, { recursive: true, force: true });
  execFileSync(process.execPath, [
    path.join(root, 'node_modules/typescript/bin/tsc'), '--ignoreConfig', 'api/summary.ts', '--outDir', out, '--rootDir', '.', '--module', 'node16',
    '--moduleResolution', 'node16', '--target', 'es2022', '--skipLibCheck', '--types', 'node', '--strict', '--esModuleInterop',
  ], { cwd: root, stdio: 'pipe' });
  supa = createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.headers.authorization !== 'Bearer iyi') { res.statusCode = 401; return res.end('{"msg":"bad"}'); }
    res.end(JSON.stringify(user));
  });
  bin = createServer(async (req, res) => {
    puts.push({ method: req.method, key: req.headers['x-master-key'], type: req.headers['content-type'], body: JSON.parse(await read(req)) });
    res.writeHead(binStatus, { 'Content-Type': 'application/json' });
    res.end('{}');
  });
  process.env.EXPO_PUBLIC_SUPABASE_URL = await listen(supa);
  process.env.EXPO_PUBLIC_SUPABASE_KEY = 'test-public';
  process.env.JSONBIN_URL = await listen(bin);
  const mod = createRequire(import.meta.url)(path.join(out, 'api', 'summary.js'));
  const handler = mod.default?.default ?? mod.default;
  api = createServer(async (req, res) => {
    const body = await read(req);
    req.body = body ? JSON.parse(body) : undefined;
    void handler(req, res);
  });
  apiUrl = await listen(api);
});
after(() => {
  for (const s of [supa, bin, api]) { s?.close(); s?.closeAllConnections(); }
});
beforeEach(() => {
  puts = [];
  binStatus = 200;
  user = { id: 'u1', email: 'Ad@Ornek.test', email_confirmed_at: '2026-01-01T00:00:00Z', aud: 'authenticated' };
  process.env.JSONBIN_MASTER_KEY = 'test-master';
  process.env.COACH_ALLOWED_EMAILS = 'ad@ornek.test';
});
const good = { streakDays: 14, brief: 'Sabah senin. Öğleden sonra stüdyo.', tasks: ['Görev 1', 'Görev 2'], ...WALLET };
async function call(body = good, token = 'iyi', method = 'PUT') {
  const r = await fetch(apiUrl, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: method === 'PUT' ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, text: await r.text() };
}

test('geçerli istek JSONBin\'e doğru başlık ve gövdeyle gider', async () => {
  assert.equal((await call()).status, 200);
  assert.deepEqual(puts, [{ method: 'PUT', key: 'test-master', type: 'application/json', body: good }]);
  await call({ ...good, gizli: 1 });
  assert.deepEqual(puts[1].body, good);
});

test('yetkisiz, eksik kurulum ya da bozuk istek JSONBin\'e ulaşmaz', async () => {
  assert.equal((await call(good, 'iyi', 'GET')).status, 405);
  assert.equal((await call(good, null)).status, 401);
  assert.equal((await call(good, 'kotu')).status, 401);
  assert.equal((await call({ streakDays: 'x', tasks: [] })).status, 400);
  assert.equal((await call({ streakDays: 1, tasks: [] })).status, 400); // brief zorunlu: eski sürüm brifingi silmesin
  user.email_confirmed_at = null;
  assert.equal((await call()).status, 403);
  user.email_confirmed_at = '2026-01-01T00:00:00Z';
  user.email = 'yabanci@ornek.test';
  assert.equal((await call()).status, 403);
  delete process.env.JSONBIN_MASTER_KEY;
  assert.equal((await call()).status, 503);
  assert.equal(puts.length, 0);
});

test('JSONBin hata verirse düzgün hata döner, anahtar sızmaz', async () => {
  binStatus = 401;
  const r = await call();
  assert.equal(r.status, 502);
  assert.ok(!r.text.includes('test-master'));
});

// ── İstemci ────────────────────────────────────────────────────────────────
test('istemci: değişmeyen özet yeniden gitmez, hata uygulamayı düşürmez, simülasyon gönderilmez', async () => {
  const g = (globalThis.__sum = {
    travel: false,
    entries: { 'timer:last': { v: 25, at: '2026-12-01T10:00:00Z' }, 'buy:kivil': { v: 5, at: '2026-12-01T10:00:00Z' } },
    brief: { day: '2026-12-01', loading: true, brief: { headline: 'Başlık', body: 'Ayrıntı.' } },
    session: { access_token: 'iyi' },
    state: { interests: [], interestSessions: [], tasks: [T('A', '2026-12-01'), T('Proje', null, 'pending', { category: 'project', dueDate: '2026-12-20' })], rules: [], mvdByDay: {}, today: '2026-12-01', chainDays: { '2026-11-30': { status: 'full', earnedPoints: 20, targetPoints: 20, snapshot: { done: [], missed: [] } } } },
  });
  const stubs = {
    'react-native': `export const Platform = { OS: 'web' };`,
    '@/lib/app-time': `export const isTimeTraveling = () => globalThis.__sum.travel;`,
    '@/lib/supabase': `export const supabase = { auth: { getSession: async () => ({ data: { session: globalThis.__sum.session } }) } };`,
    '@/store/app-store': `export const useAppStore = { getState: () => globalThis.__sum.state };`,
    '@/lib/brief': `export const useBriefStore = { getState: () => globalThis.__sum.brief };`,
    '@/lib/characters': `export const useCharacters = { getState: () => ({ items: [{ id: 'kivil', name: 'Kıvıl', slot: 'companion', mult: 1.1, tag: 'tavsan' }] }) };`,
    '@/lib/date': `export const dayKey = (d) => d.toISOString().slice(0, 10);`,
    '@/store/settings-store': `export const useSettings = { getState: () => ({ entries: globalThis.__sum.entries }) };`,
    '@/lib/order': `export const sortTasks = (t) => t;`,
  };
  const hooks = registerHooks({
    resolve(spec, ctx, next) {
      if (stubs[spec]) return { url: `data:text/javascript,${encodeURIComponent(stubs[spec])}`, shortCircuit: true };
      if (spec.startsWith('@/')) return next(pathToFileURL(path.join(root, 'src', `${spec.slice(2)}.ts`)).href, ctx);
      return next(spec, ctx);
    },
  });
  const realFetch = globalThis.fetch;
  const sent = [];
  let reply = () => new Response('{}');
  globalThis.fetch = async (url, init) => { sent.push({ url, ...init, body: JSON.parse(init.body) }); return reply(); };
  try {
    const { pushSummary, resetSummary } = await import('../src/lib/summary.ts');
    g.travel = true;
    await pushSummary();
    g.travel = false;
    g.session = null;
    await pushSummary();
    g.session = { access_token: 'iyi' };
    await pushSummary(); // brifing yükleniyor
    assert.equal(sent.length, 0);
    g.brief = { ...g.brief, loading: false };

    await pushSummary();
    await pushSummary();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].method, 'PUT');
    assert.deepEqual(sent[0].body, { streakDays: 1, brief: 'Başlık. Ayrıntı.', tasks: ['A', 'Proje'], balance: 20, character: 'Kor', inventory: ['Kıvıl'], activeMainCat: 'erkek', repairedChainStatus: 'saglam', characterMultipliers: { Kıvıl: 1.1 }, characterInterestTags: { Kıvıl: 'Spor' }, customTimerMinutes: 25, deadlineDate: '2026-12-20' });

    g.state = { ...g.state, tasks: [T('A', '2026-12-01', 'done'), T('B', null)] };
    reply = () => { throw new TypeError('ağ yok'); };
    await pushSummary(); // fırlatmaz
    await pushSummary(); // aynı özet hemen yeniden denenmez
    assert.equal(sent.length, 2);
    g.state = { ...g.state, tasks: [T('C', null)] };
    reply = () => new Response('{}');
    await pushSummary(); // yeni değişiklik beklemeden gider
    assert.deepEqual(sent[2].body.tasks, ['C']);
    resetSummary();
    await pushSummary();
    assert.equal(sent.length, 4);
    // brifing değişince gider; gönderim sürerken gelen değişiklik kaçmaz
    g.brief = { ...g.brief, brief: { headline: 'Yeni', body: '' } };
    const p = pushSummary();
    await pushSummary();
    g.brief = { ...g.brief, day: '2026-11-30' }; // dünün brifingi bugüne yazılmaz
    await p;
    assert.equal(sent.at(-1).body.brief, '');
  } finally {
    globalThis.fetch = realFetch;
    hooks.deregister();
  }
});
