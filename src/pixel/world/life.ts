// Dünyanın canlı pikselleri: şelale akışı, göl ışıltısı, duman, kuşlar, kelebekler, ateş böcekleri, yağmur…
// Her kare yalnızca birkaç yüz piksel boyar. Kare numarası dışında durum tutmaz.

import type { RGB, Sky } from '../../shared/sky';
import { flowerList, hash, HOUSE_H, HOUSE_W, starList, type WorldLayout } from './paint';

export interface Mood {
  /** Günün ilerlemesi 0..1 */
  progress: number;
  full: boolean;
  /** Günlük zincir tehlikede: yağmur */
  risk: boolean;
  colors: readonly RGB[];
}

type Dot = (x: number, y: number, c: RGB, alpha?: number) => void;

const FOAM: RGB[] = [
  [255, 255, 255],
  [207, 245, 242],
  [143, 221, 224],
  [91, 191, 203],
];
const mul = (c: RGB, l: RGB): RGB => [c[0] * l[0], c[1] * l[1], c[2] * l[2]];

export function drawLife(dot: Dot, L: WorldLayout, sky: Sky, f: number, m: Mood) {
  const lit = (c: RGB) => mul(c, sky.light);
  const night = sky.stars > 0.4;
  const unit = Math.min(L.w, L.h);

  // ── Şelale ──
  const w = L.fall;
  for (let x = -w.wide; x <= w.wide; x++) {
    const seed = Math.floor(hash(x + 50, 1, 101) * 23);
    for (let y = w.top; y <= w.base + 1; y++) {
      if (Math.abs(x) > (y < w.ledge ? w.half : w.wide)) continue;
      const v = (((y - f + seed) % 9) + 9) % 9;
      // Parlaklık kademesiz akar: çizgi kayar, piksel yanıp sönmez.
      const k = 0.5 + 0.5 * Math.cos((v / 9) * Math.PI * 2);
      dot(w.x + x, y, lit(FOAM[3]), 255);
      dot(w.x + x, y, lit(FOAM[0]), Math.round(40 + 150 * k));
    }
  }
  // Basamak ve dip köpüğü
  for (let x = -w.wide - 1; x <= w.wide + 1; x++) {
    const b = 0.5 + 0.5 * Math.sin(f * 0.11 + hash(x, 1, 102) * 6.3);
    dot(w.x + x, w.ledge, lit(FOAM[0]), Math.round(110 + 110 * b));
    dot(w.x + x, w.base + 1, lit(FOAM[0]), Math.round(120 + 110 * b));
    dot(w.x + x, w.base, lit(FOAM[1]), Math.round(140 * (1 - b)));
  }
  // Su buharı
  for (let i = 0; i < 5; i++) {
    const p = ((f * 0.3 + i * 5) % 24) / 24;
    dot(Math.round(w.x + Math.sin(i * 2 + p * 4) * (w.wide + 3)), Math.round(w.base - p * unit * 0.08), lit(FOAM[0]), Math.round(130 * Math.sin(Math.PI * p)));
  }

  // ── Göl ──
  const p = L.pond;
  for (let i = 0; i < 12; i++) {
    const y = Math.round(p.y + (hash(i, 1, 105) - 0.4) * p.ry * 1.3);
    const half = Math.sqrt(Math.max(0, 1 - ((y - p.y) / p.ry) ** 2)) * p.rx * 0.82;
    const x = Math.round(p.x + (hash(i, 2, 105) - 0.5) * 2 * half + Math.sin(f * 0.08 + i) * 2);
    const a = Math.max(0, Math.sin(f * 0.06 + i * 1.7));
    for (let k = 0; k < 3; k++) dot(x + k, y, lit(FOAM[1]), Math.round(150 * a));
  }

  // ── Kulübe: duman, gece pencere ışığı ──
  const hx = L.house.x - HOUSE_W / 2;
  const hy = L.house.y - HOUSE_H;
  for (let i = 0; i < 4; i++) {
    const q = ((f * 0.28 + i * 9) % 36) / 36;
    const c: RGB = [232, 232, 236];
    const x = Math.round(hx + 9 + Math.sin(q * 5 + i) * 1.4 + q * 5);
    const y = Math.round(hy - 1 - q * unit * 0.1);
    dot(x, y, lit(c), Math.round(190 * Math.sin(Math.PI * q)));
    if (q > 0.3) dot(x + 1, y, lit(c), Math.round(150 * Math.sin(Math.PI * q)));
  }
  if (sky.stars > 0.1) {
    const warm: RGB = [255, 214, 120];
    for (const [dx, dy] of [[3, 8], [4, 8], [3, 9], [4, 9]]) dot(hx + dx, hy + dy, warm);
    dot(hx + 2, hy + 10, warm, Math.round(70 + 30 * Math.sin(f * 0.07)));
  }

  // ── Otlarda rüzgâr: gezen açık dalga ──
  const depth = L.h - L.horizon;
  for (let i = 0; i < 26; i++) {
    const y = L.horizon + 8 + Math.floor(hash(i, 1, 106) * (depth - 10));
    const x = Math.floor((hash(i, 2, 106) * L.w + f * 0.25) % (L.w + 10)) - 5;
    const a = Math.max(0, Math.sin(f * 0.05 + i));
    dot(x, y, lit([188, 222, 130]), Math.round(60 * a));
    dot(x + 1, y - 1, lit([188, 222, 130]), Math.round(50 * a));
  }

  if (!night && !m.risk) {
    // ── Kuşlar ──
    for (let i = 0; i < 3; i++) {
      const x = Math.round((((f * (0.35 + i * 0.07) + hash(i, 1, 107) * 300) % (L.w + 60)) + L.w + 60) % (L.w + 60)) - 30;
      const y = Math.round(L.horizon * (0.35 + i * 0.13) + Math.sin(f * 0.05 + i * 2) * 4);
      const wing = Math.floor(f / 5 + i) % 2 ? -1 : 1;
      const c: RGB = [52, 62, 84];
      dot(x, y, c, 220);
      dot(x - 1, y + wing, c, 220);
      dot(x + 1, y + wing, c, 220);
      dot(x - 2, y + wing, c, 150);
      dot(x + 2, y + wing, c, 150);
    }
    // ── Kelebekler: gün ilerledikçe çoğalır ──
    const n = Math.round(m.progress * 5) + (m.full ? 2 : 0);
    const spots = flowerList(L, n);
    spots.forEach((s, i) => {
      const x = Math.round(s.x + Math.sin(f * 0.035 + i * 2.1) * 7);
      const y = Math.round(s.y - 5 + Math.sin(f * 0.06 + i) * 4);
      const c = m.colors[i % m.colors.length];
      const open = Math.floor(f / 4 + i) % 2 === 0;
      dot(x, y, [60, 40, 40]);
      dot(x - 1, y - (open ? 1 : 0), c);
      dot(x + 1, y - (open ? 1 : 0), c);
    });
  }

  if (night) {
    // ── Yıldız kırpışması ──
    starList(L).forEach((s, i) => {
      if (i % 4 === 0) dot(s.x, s.y, [255, 255, 255], Math.round(200 * sky.stars * Math.max(0, Math.sin(f * 0.05 + i))));
    });
    // ── Ateş böcekleri ──
    const n = 4 + Math.round(m.progress * 12) + (m.full ? 8 : 0);
    for (let i = 0; i < n; i++) {
      const x = Math.round(hash(i, 1, 108) * L.w + Math.sin(f * 0.03 + i * 1.9) * 9);
      const y = Math.round(L.horizon + 12 + hash(i, 2, 108) * (depth - 20) + Math.sin(f * 0.045 + i) * 5);
      const a = 0.5 + 0.5 * Math.sin(f * 0.06 + i * 2.3);
      dot(x, y, [255, 236, 130], Math.round(255 * a));
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(x + dx, y + dy, [255, 226, 110], Math.round(70 * a));
    }
    // ── Kayan yıldız: tamamlanan günde daha sık ──
    const every = m.full ? 70 : 210;
    const q = f % every;
    if (q < 12) {
      const n2 = Math.floor(f / every);
      const x = Math.round(L.w * (0.25 + hash(n2, 1, 109) * 0.6) - q * 3);
      const y = Math.round(L.horizon * (0.1 + hash(n2, 2, 109) * 0.3) + q * 1.6);
      for (let k = 0; k < 6; k++) dot(x + k * 2, y - k, [255, 255, 255], 220 - k * 34);
    }
  }

  // ── Yağmur: zincir tehlikede ──
  if (m.risk) {
    const drops = Math.round((L.w * L.h) / 330);
    for (let i = 0; i < drops; i++) {
      const x = Math.floor((hash(i, 1, 110) * (L.w + 40) - f * 0.6 + 4000) % (L.w + 40)) - 20;
      const y = Math.floor((hash(i, 2, 110) * L.h + f * (5 + hash(i, 3, 110) * 3)) % L.h);
      dot(x, y, [196, 220, 240], 120);
      dot(x - 1, y + 1, [196, 220, 240], 120);
    }
  }
}
