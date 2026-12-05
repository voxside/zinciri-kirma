// api/mcp.ts uçtan uca: derlenmiş uç nokta + sahte Supabase REST sunucusu. Gerçek veriye dokunmaz.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { rmSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// node_modules altında: paketler çözülsün, depoya girmesin.
const out = path.join(root, 'node_modules', '.cache', 'mcp-test');
const KEY = 'zk_' + 'a'.repeat(40);
const TZ = 'Europe/Istanbul';
const dayStr = (d) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const today = dayStr(new Date());
const shift = (n) => new Date(Date.parse(today + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

const base = {
  face: 'front', status: 'pending', priority: 'medium', energy_required: 'medium', plan_date: null, due_date: null,
  due_time: null, est_minutes: null, progress: null, is_minimum: false, rule_id: null, source_ref: null,
};
const tables = {
  profiles: { timezone: TZ, display_name: 'Test' },
  tasks: [
    { ...base, id: 't1', title: 'Devreden', category: 'todo', plan_date: shift(-4) },
    { ...base, id: 't2', title: 'Eski günlük kopya', category: 'call', plan_date: shift(-4), rule_id: 'r1' },
    { ...base, id: 't3', title: 'Bitmiş ve kaldırılmış', category: 'todo', plan_date: today, status: 'done' },
    { ...base, id: 't7', title: 'Dün kaçırılan ders', category: 'todo', plan_date: shift(-1), source_ref: 'class:b1' },
    { ...base, id: 't4', title: 'Gecikmiş proje', category: 'project', due_date: shift(-2) },
    { ...base, id: 't5', title: 'Bugün teslim', category: 'project', due_date: today },
    { ...base, id: 't6', title: 'Haftaya', category: 'shopping', due_date: shift(3), due_time: '10:00:00' },
  ],
  recurring_rules: [
    { id: 'r1', title: 'Aileyi ara', category: 'call', face: 'front', interval_days: 1, anchor_date: shift(-30), active: true, priority: 'medium', due_time: '09:30:00', est_minutes: 5, is_minimum: false },
  ],
  chain_days: [{ day: shift(-5), status: 'full', earned_points: 5, target_points: 5, snapshot: {} }],
  weekly_blocks: [
    { id: 'b1', weekday: new Date(today + 'T00:00:00Z').getUTCDay(), start_time: '13:00:00', end_time: '18:00:00', label: 'Örnek Ders', code: 'ABC101', room: 'E007', teacher: null, valid_from: shift(-60), valid_until: null },
    { id: 'b2', weekday: new Date(shift(1) + 'T00:00:00Z').getUTCDay(), start_time: '09:00:00', end_time: '10:00:00', label: 'Yarının dersi', code: null, room: null, teacher: null, valid_from: shift(-60), valid_until: null },
  ],
  calendar_events: [
    { id: 'e1', external_id: 'g1', title: 'Bugünkü', starts_at: `${today}T10:00:00+03:00`, ends_at: `${today}T11:00:00+03:00`, all_day: false, location: null, source: 'google' },
    { id: 'e2', external_id: 'g2', title: 'Yarınki', starts_at: `${shift(1)}T10:00:00+03:00`, ends_at: null, all_day: false, location: null, source: 'google' },
  ],
};

let rest, api, apiUrl;
const calls = [];
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));

before(async () => {
  rmSync(out, { recursive: true, force: true });
  execFileSync(
    process.execPath,
    [path.join(root, 'node_modules/typescript/bin/tsc'), '--ignoreConfig', 'api/mcp.ts', '--outDir', out, '--rootDir', '.', '--module', 'node16',
      '--moduleResolution', 'node16', '--target', 'es2022', '--skipLibCheck', '--types', 'node', '--strict', '--esModuleInterop'],
    { cwd: root, stdio: 'pipe' },
  );
  rest = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      const table = u.pathname.split('/').pop();
      calls.push({ method: req.method, table, query: u.searchParams, body });
      let data = [];
      if (table === 'ingest_keys') {
        const hash = createHash('sha256').update(KEY).digest('hex');
        data = u.searchParams.get('key_hash') === `eq.${hash}` ? [{ id: 'k1', user_id: 'u1' }] : [];
      } else if (req.method === 'GET') data = tables[table] ?? [];
      const single = (req.headers.accept ?? '').includes('vnd.pgrst.object');
      const payload = single && Array.isArray(data) ? (data[0] ?? null) : table === 'profiles' && !single ? [data] : data;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(payload));
    });
  });
  process.env.EXPO_PUBLIC_SUPABASE_URL = await listen(rest);
  process.env.SUPABASE_SECRET_KEY = 'test-secret';
  const mod = createRequire(import.meta.url)(path.join(out, 'api', 'mcp.js'));
  const handler = mod.default?.default ?? mod.default;
  api = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      req.body = body ? JSON.parse(body) : undefined;
      void handler(req, res);
    });
  });
  apiUrl = await listen(api);
});
after(() => {
  rest?.close();
  api?.close();
  rest?.closeAllConnections();
  api?.closeAllConnections();
});

async function call(name, args, key = KEY) {
  const r = await fetch(`${apiUrl}/api/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  });
  const json = await r.json();
  return { status: r.status, headers: r.headers, result: json.result, text: json.result?.content?.[0]?.text };
}

test('geçersiz anahtar reddedilir, yanıt önbelleğe alınmaz', async () => {
  const r = await call('bugunu_oku', {}, 'zk_' + 'b'.repeat(40));
  assert.equal(r.status, 401);
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('bugunu_oku: devir, sabit görev, teslimler, seri ve takvim', async () => {
  calls.length = 0;
  const r = await call('bugunu_oku', {});
  assert.equal(r.status, 200, JSON.stringify(r.result));
  const d = JSON.parse(r.text);
  const titles = d.planli_gorevler.map((x) => x.baslik);
  assert.deepEqual(titles.sort(), ['Aileyi ara', 'Bitmiş ve kaldırılmış', 'Devreden'].sort());
  assert.deepEqual(d.dersler.map((x) => [x.kod, x.saat, x.durum]), [['ABC101', '13:00-18:00', 'bekliyor']]);
  assert.equal(d.planli_gorevler.find((x) => x.baslik === 'Devreden').devreden, true);
  assert.equal(d.planli_gorevler[0].saat, '09:30', 'saatli görev önce');
  assert.deepEqual(d.gecikmis_teslimler.map((x) => x.baslik), ['Gecikmiş proje']);
  assert.deepEqual(d.bugun_teslim.map((x) => x.baslik), ['Bugün teslim']);
  assert.deepEqual(d.yaklasan_teslimler.map((x) => x.baslik), ['Haftaya']);
  assert.equal(d.seri_gun, 0, 'açılmayan günler seriyi bitirir');
  assert.deepEqual(d.takvim.map((x) => x.title), ['Bugünkü']);
  // Güvenlik: her veri sorgusu anahtar sahibinin kimliğiyle sınırlı
  for (const c of calls.filter((x) => ['tasks', 'recurring_rules', 'chain_days', 'calendar_events', 'weekly_blocks'].includes(x.table)))
    assert.equal(c.query.get('user_id'), 'eq.u1', c.table);
});

test('seri: uygulamadaki gibi Zaman Testi işaretinden önceki günler sayılmaz', async () => {
  const saved = { chain: tables.chain_days, prof: tables.profiles };
  const full = (n) => ({ day: shift(n), status: 'full', earned_points: 5, target_points: 5, snapshot: {} });
  tables.chain_days = [full(-1), full(-2), full(-3)];
  try {
    assert.equal(JSON.parse((await call('bugunu_oku', {})).text).seri_gun, 3, 'işaret yokken üç gün');
    // İşaret iki gün önce konmuş: o gün sayılır, öncesi sayılmaz
    tables.profiles = { ...saved.prof, settings: { [`reset:${shift(-2)}`]: { v: '120|30', at: `${shift(-2)}T12:00:00.000Z` } } };
    assert.equal(JSON.parse((await call('bugunu_oku', {})).text).seri_gun, 2);
    // Geri alınmış işaret (boş değer) seriyi kesmez
    tables.profiles = { ...saved.prof, settings: { [`reset:${shift(-2)}`]: { v: '', at: `${shift(-1)}T12:00:00.000Z` } } };
    assert.equal(JSON.parse((await call('bugunu_oku', {})).text).seri_gun, 3);
  } finally {
    tables.chain_days = saved.chain;
    tables.profiles = saved.prof;
  }
});

test('takvim: aralik verilince yalnızca listede olmayan google kaydı kaldırılır', async () => {
  calls.length = 0;
  const r = await call('takvim_etkinlikleri_yaz', {
    etkinlikler: [{ external_id: 'g1', title: 'Bugünkü', starts_at: `${today}T10:00:00+03:00` }],
    aralik: { baslangic: `${today}T00:00:00+03:00`, bitis: `${shift(7)}T00:00:00+03:00` },
  });
  assert.deepEqual(JSON.parse(r.text), { yazilan: 1, kaldirilan: 1 });
  const patch = calls.find((c) => c.method === 'PATCH' && c.table === 'calendar_events');
  assert.equal(patch.query.get('id'), 'in.(e2)');
  assert.equal(patch.query.get('user_id'), 'eq.u1');
});

test('takvim: aralik yoksa hiçbir kayıt kaldırılmaz; boş liste reddedilir', async () => {
  calls.length = 0;
  await call('takvim_etkinlikleri_yaz', { etkinlikler: [{ external_id: 'g9', title: 'X', starts_at: `${today}T10:00:00+03:00` }] });
  assert.equal(calls.some((c) => c.method === 'PATCH' && c.table === 'calendar_events'), false);
  const r = await call('takvim_etkinlikleri_yaz', { etkinlikler: [] });
  assert.equal(r.result.isError, true);
});
