// Suyun kesintisiz döngüsü: şelale akışı, köpük, damla, buhar, göl halkaları ve ışıltı.
// Bütün hareketler WATER_FRAMES karede tam tur atar; son kare ilk kareye sıçramadan bağlanır.
// Kareler bir kez üretilir; ekran kartı sırayla gösterir (kare başına JavaScript çalışmaz). Testler: tests/water.test.mjs

import type { RGB } from '../../shared/sky';
import { dither, fallHalf, hash, noise, Raster, WATER, type WorldLayout } from './paint';

export const WATER_FRAMES = 48;
export const WATER_MS = 50;

const TAU = Math.PI * 2;
const WHITE: RGB = [255, 255, 255];
const FOAM: RGB = [238, 252, 250];
const tone = (i: number): RGB => {
  const k = Math.max(0, Math.min(WATER.length - 1.001, i));
  const a = WATER[Math.floor(k)];
  const b = WATER[Math.floor(k) + 1];
  const t = k - Math.floor(k);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
};

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Suyun kapladığı alan: yalnızca burası canlıdır. */
export function waterBox(L: WorldLayout): Box {
  const unit = Math.min(L.w, L.h);
  const x0 = Math.max(0, Math.min(L.fall.x - L.fall.wide - Math.round(unit * 0.08), L.pond.x - L.pond.rx - 6));
  const x1 = Math.min(L.w, Math.max(L.fall.x + L.fall.wide + Math.round(unit * 0.08), L.pond.x + L.pond.rx + 6));
  const y0 = L.fall.top - 3;
  const y1 = Math.min(L.h, L.pond.y + L.pond.ry + 5);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** mask: 1 şelale · 2 göl · 0 kara (taşlar dahil) */
export function paintWater(L: WorldLayout, mask: Uint8Array, frame: number): Raster {
  const b = waterBox(L);
  const r = new Raster(b.w, b.h);
  const f = L.fall;
  const p = L.pond;
  const unit = Math.min(L.w, L.h);
  const s = Math.max(1, unit / 130);
  const T = frame / WATER_FRAMES;
  const dot = (x: number, y: number, c: RGB, alpha: number) => {
    if (alpha > 3) r.set(Math.round(x) - b.x, Math.round(y) - b.y, c, Math.min(255, Math.round(alpha)));
  };
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= L.w || y >= L.h ? 0 : mask[x + y * L.w]);

  for (let y = b.y; y < b.y + b.h; y++)
    for (let x = b.x; x < b.x + b.w; x++) {
      const m = at(x, y);
      if (m === 1) {
        // ── Akış: iki piksellik şeritler, her biri kendi hızında (döngü başına tam sayı tur) ──
        const low = y >= f.ledge ? 1 : 0;
        const half = fallHalf(L, y);
        const lane = Math.floor((x - f.x + 60) / 2);
        const period = 8 + Math.floor(hash(lane, low, 201) * 4);
        const turns = 5 + Math.floor(hash(lane, low, 202) * 2) + low;
        const flow = 0.5 + 0.5 * Math.cos(TAU * (y / period - turns * T + hash(lane, low, 203)));
        const fine = 0.5 + 0.5 * Math.cos(TAU * (y / 5 - (turns + 3) * T + hash(x, low, 204)));
        const side = Math.abs(x - f.x) / Math.max(1, half);
        const lip = Math.max(0, 1 - (y - (low ? f.ledge : f.top)) / (4 * s));
        const spray = Math.max(0, 1 - ((low ? f.base : f.ledge) - y) / (6 * s));
        dot(x, y, tone(2.5 + side * side * 1.7 + (hash(lane, low, 205) - 0.5) * 1.2 - flow * 1.25 - fine * 0.3 - lip * 1.3 - spray * 1.2), 255);
      } else if (m === 2) {
        const dx = x - f.x;
        const dy = y - (f.base + 2);
        // ── Halkalar: şelalenin dibinden açılıp söner ──
        const e = Math.hypot(dx, dy * 2.5) - f.wide;
        const ring = 0.5 + 0.5 * Math.cos(TAU * (e / (9 * s) - 3 * T));
        const fade = Math.exp(-Math.max(0, e) / (unit * 0.17));
        let a = Math.max(0, ring - 0.45) * 1.8 * fade * 150;
        // ── Yatay ışıltı: gezinen kısa çizgiler ──
        const sway = Math.sin(TAU * (T + hash(y, 1, 211))) * 2.2 * s;
        const line = noise((x + sway) * 0.11, y * 0.9, 212) + dither(x, y) * 0.04;
        a += Math.max(0, Math.min(1, (line - 0.6) * 5)) * 95 * (0.55 + 0.45 * Math.sin(TAU * (T + hash(y, 2, 213))));
        // ── Şelalenin dalgalı yansıması ──
        const wob = Math.sin(TAU * (2 * T) + y * 0.9) * 1.1;
        const mirror = Math.max(0, 1 - Math.abs(dx + wob) / (f.wide + 1)) * Math.max(0, 1 - dy / (p.ry * 1.9));
        a += mirror * 80;
        dot(x, y, tone(0.4), Math.min(205, a));
        // ── Kıyıya vuran ince köpük ──
        if (!at(x - 1, y) || !at(x + 1, y) || !at(x, y + 1)) dot(x, y, FOAM, 70 + 60 * Math.sin(TAU * (T + noise(x * 0.06, y * 0.1, 214) * 2)));
      }
    }

  // ── Köpük kümeleri: basamakta küçük, dipte büyük; doğar, kabarır, söner ──
  const puffs = (cx: number, cy: number, half: number, n: number, size: number, seed: number) => {
    for (let i = 0; i < n; i++) {
      const q = (T * (1 + (i % 2)) + hash(i, 1, seed)) % 1;
      const u = (i + 0.5) / n - 0.5 + (hash(i, 2, seed) - 0.5) * 0.12;
      const life = Math.sin(Math.PI * q);
      const x0 = cx + u * 2 * half + Math.sign(u) * q * 2 * s;
      const y0 = cy - life * size * 0.7 * (1 - Math.abs(u));
      const R = size * (0.45 + 0.55 * life) * (0.7 + hash(i, 3, seed) * 0.5);
      for (let y = -Math.ceil(R); y <= R; y++)
        for (let x = -Math.ceil(R * 1.4); x <= R * 1.4; x++) {
          const d = (x / (R * 1.4)) ** 2 + (y / R) ** 2;
          if (d < 1) dot(x0 + x, y0 + y, d < 0.35 && y <= 0 ? WHITE : FOAM, life * 205 * (1 - d * 0.65));
        }
    }
  };
  puffs(f.x, f.ledge, f.half, Math.max(4, Math.round(f.half * 1.1)), 1.3 * s, 221);
  puffs(f.x, f.base + 1, f.wide + 1, Math.max(6, Math.round(f.wide * 1.2)), 2.1 * s, 222);

  // ── Sıçrayan damlalar ──
  for (let i = 0; i < 12; i++) {
    const q = (T * 2 + hash(i, 1, 231)) % 1;
    const dir = hash(i, 2, 231) > 0.5 ? 1 : -1;
    const x = f.x + dir * (f.wide * (0.3 + hash(i, 3, 231) * 0.7) + q * 5 * s);
    const y = f.base - (5 + hash(i, 4, 231) * 5) * s * 4 * q * (1 - q) * 0.7;
    dot(x, y, WHITE, 190 * Math.sin(Math.PI * q));
  }

  // ── Su buharı: titreşimli, çok saydam ──
  for (let i = 0; i < 7; i++) {
    const q = (T + i / 7) % 1;
    const R = (2.5 + q * 4.5) * s;
    const x0 = f.x + (hash(i, 1, 241) - 0.5) * f.wide * 3 + Math.sin(TAU * q + i) * 2 * s;
    const y0 = f.base - q * unit * 0.13;
    for (let y = -Math.ceil(R); y <= R; y++)
      for (let x = -Math.ceil(R); x <= R; x++) {
        const d = Math.hypot(x, y) / R;
        if (d < 1) dot(x0 + x, y0 + y, FOAM, (1 - d) * 66 * Math.sin(Math.PI * q) * (1 + dither(Math.round(x0 + x), Math.round(y0 + y)) * 0.9));
      }
  }
  return r;
}
