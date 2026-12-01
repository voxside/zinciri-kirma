/// <reference types="node" />
// Zinciri Kırma — durağan piksel şelale karesi (PNG). iOS widget'ları (Scriptable vb.) canlı sayfa gösteremez; bu uç
// saate göre boyanmış tek kare verir. Kişisel veri içermez, oturum istemez.
//
//   /api/scene?w=364&h=382&px=3&saat=14
//   w, h: piksel (120–1200) · px: sanat pikseli (2–6) · saat: 0–23,9 (yoksa İstanbul saati)

import type { IncomingMessage, ServerResponse } from 'node:http';
import { deflateSync } from 'node:zlib';

import { paintClouds, paintLand, paintSky, type Raster, worldLayout } from '../src/pixel/world/paint.js';
import { moonPhase, skyAt } from '../src/shared/sky.js';

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc(body));
  return Buffer.concat([size, body, sum]);
}

/** Sanat piksellerini büyüterek PNG'ye çevirir. */
function png(r: Raster, w: number, h: number, px: number): Buffer {
  const line = w * 3 + 1;
  const raw = Buffer.alloc(line * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (Math.floor(x / px) + Math.floor(y / px) * r.w) * 4;
      const o = y * line + 1 + x * 3;
      raw[o] = r.data[i];
      raw[o + 1] = r.data[i + 1];
      raw[o + 2] = r.data[i + 2];
    }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function scene(w: number, h: number, minute: number, now: Date): Raster {
  const L = worldLayout(w, h);
  const sky = skyAt(minute);
  const out = paintSky(L, sky, { phase: moonPhase(now), rainbow: false });
  const over = (src: Raster, light: readonly number[]) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (x + y * src.w) * 4;
        const a = src.data[i + 3];
        if (a) out.set(x, y, [src.data[i] * light[0], src.data[i + 1] * light[1], src.data[i + 2] * light[2]], a);
      }
  };
  over(paintClouds(L, sky, 0, 0), [1, 1, 1]);
  over(paintClouds(L, sky, 1, 0), [1, 1, 1]);
  over(paintLand(L, { flowers: Math.round((w * h) / 1600), colors: [[255, 138, 61], [255, 255, 255], [45, 212, 191], [255, 143, 177]] }), sky.light);
  return out;
}

const clamp = (v: string | null, lo: number, hi: number, fallback: number) => {
  const n = v === null || v === '' ? NaN : Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
};

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Yalnızca GET.');
  }
  const q = new URL(req.url ?? '/', 'http://x').searchParams;
  const w = Math.round(clamp(q.get('w'), 120, 1200, 364));
  const h = Math.round(clamp(q.get('h'), 120, 1200, 382));
  const px = Math.round(clamp(q.get('px'), 2, 6, 3));
  const now = new Date();
  const [hh, mm] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now).split(':').map(Number);
  const minute = Math.floor(clamp(q.get('saat'), 0, 23.99, (hh * 60 + mm) / 60) * 60);
  const body = png(scene(Math.ceil(w / px), Math.ceil(h / px), minute, now), w, h, px);
  res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': body.length, 'Cache-Control': 'public, max-age=300, s-maxage=300', 'Access-Control-Allow-Origin': '*' });
  res.end(req.method === 'HEAD' ? undefined : body);
}
