// api/scene.ts: derlenmiş uç nokta geçerli PNG üretir. public/sw.js: neyi önbelleğe alır, neyi almaz.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import zlib from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'node_modules', '.cache', 'scene-test');
let server, base;

before(async () => {
  fs.rmSync(out, { recursive: true, force: true });
  execFileSync(process.execPath, [
    path.join(root, 'node_modules/typescript/bin/tsc'), '--ignoreConfig', 'api/scene.ts', '--outDir', out, '--rootDir', '.', '--module', 'node16',
    '--moduleResolution', 'node16', '--target', 'es2022', '--skipLibCheck', '--types', 'node', '--strict', '--esModuleInterop',
  ], { cwd: root, stdio: 'pipe' });
  const mod = createRequire(import.meta.url)(path.join(out, 'api', 'scene.js'));
  const handler = mod.default?.default ?? mod.default;
  server = createServer((req, res) => void handler(req, res));
  base = await new Promise((r) => server.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${server.address().port}`)));
});
after(() => {
  server?.close();
  server?.closeAllConnections();
});

const size = (b) => [b.readUInt32BE(16), b.readUInt32BE(20)];

test('widget karesi: geçerli PNG, sınırlanan boyut, saate göre değişir', async () => {
  const get = async (q) => {
    const r = await fetch(`${base}/api/scene${q}`);
    return { r, b: Buffer.from(await r.arrayBuffer()) };
  };
  const day = await get('?w=180&h=170&px=3&saat=13');
  assert.equal(day.r.status, 200);
  assert.equal(day.r.headers.get('content-type'), 'image/png');
  assert.match(day.r.headers.get('cache-control'), /max-age=300/);
  assert.deepEqual(size(day.b), [180, 170]);
  const idat = day.b.indexOf('IDAT');
  const raw = zlib.inflateSync(day.b.subarray(idat + 4, idat + 4 + day.b.readUInt32BE(idat - 4)));
  assert.equal(raw.length, (180 * 3 + 1) * 170);
  const night = await get('?w=180&h=170&px=3&saat=1');
  assert.ok(!day.b.equals(night.b));
  assert.deepEqual(size((await get('?w=99999&h=-5&px=0&saat=abc')).b), [1200, 120]);
  assert.deepEqual(size((await get('')).b), [364, 382]);
  assert.equal((await fetch(base, { method: 'POST' })).status, 405);
});

// ── Service worker ─────────────────────────────────────────────────────────
function worker() {
  const on = {};
  const store = new Map();
  const calls = [];
  const cache = { put: async (k, v) => void store.set(typeof k === 'string' ? k : k.url, v) };
  const self = { location: { origin: 'https://x.test' }, addEventListener: (t, f) => (on[t] = f), skipWaiting: () => calls.push('skip'), clients: { claim: async () => calls.push('claim') } };
  const ctx = {
    self, URL, Response, Promise, console,
    caches: { open: async () => cache, keys: async () => ['zk-eski', 'zk-gelistirme', 'baska'], delete: async (k) => calls.push(`sil:${k}`), match: async (k) => store.get(typeof k === 'string' ? k : k.url) },
    fetch: async (r) => {
      calls.push(`ağ:${typeof r === 'string' ? r : r.url}`);
      if (ctx.offline) throw new TypeError('çevrimdışı');
      const res = new Response('yeni');
      Object.defineProperty(res, 'type', { value: 'basic' });
      return res;
    },
    offline: false,
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8'), ctx);
  const request = (url, mode = 'no-cors', method = 'GET') => {
    let answer = null;
    on.fetch({ request: { url, mode, method }, respondWith: (p) => (answer = p) });
    return answer;
  };
  return { on, store, calls, ctx, request };
}

test('service worker: hemen devreye girer, yalnızca kendi eski önbelleğini siler', async () => {
  const w = worker();
  let p;
  w.on.install({ waitUntil: (x) => (p = x) });
  await p;
  w.on.activate({ waitUntil: (x) => (p = x) });
  await p;
  assert.deepEqual(w.calls.filter((c) => !c.startsWith('ağ')), ['skip', 'sil:zk-eski', 'claim']);
});

test('service worker: API ve başka adres karışmaz; sayfa hep ağdan, çevrimdışıysa kopyadan', async () => {
  const w = worker();
  for (const [u, m] of [['https://x.test/api/summary', 'GET'], ['https://db.test/rest/v1/tasks', 'GET'], ['https://x.test/sw.js', 'GET'], ['https://x.test/a', 'POST']]) assert.equal(w.request(u, 'cors', m), null, u);
  assert.equal(await (await w.request('https://x.test/lists', 'navigate')).text(), 'yeni');
  await new Promise((r) => setTimeout(r, 5));
  w.ctx.offline = true;
  assert.equal(await (await w.request('https://x.test/coach', 'navigate')).text(), 'yeni');
  // İçeriği adına bağlı dosya bir kez indirilir
  w.ctx.offline = false;
  const js = 'https://x.test/_expo/static/js/web/entry-abc.js';
  await w.request(js);
  const n = w.calls.length;
  await w.request(js);
  assert.equal(w.calls.length, n);
});

test('damgalama: derleme kimliği içeriğe bağlı, dosya listesi yazılır', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zk-sw-'));
  const put = (f, t) => {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), t);
  };
  const stamp = () => {
    fs.copyFileSync(path.join(root, 'public/sw.js'), path.join(dir, 'sw.js'));
    execFileSync(process.execPath, [path.join(root, 'scripts/stamp-sw.mjs'), dir], { stdio: 'pipe' });
    return fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
  };
  put('index.html', '<html>');
  put('_expo/static/js/web/entry-abcdef12.js', 'a');
  put('icons/icon-192.png', 'b');
  const one = stamp();
  assert.match(one, /const BUILD = '[a-f0-9]{12}'/);
  assert.ok(one.includes('"/_expo/static/js/web/entry-abcdef12.js"') && one.includes('"/icons/icon-192.png"'));
  assert.equal(one, stamp());
  put('index.html', '<html>2');
  assert.notEqual(one, stamp());
  fs.rmSync(dir, { recursive: true, force: true });
});
