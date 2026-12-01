// Piksel dünyanın durağan çizimi: gökyüzü, bulutlar, uzak tepeler, katmanlı çayır, kayalık, iki basamaklı şelale yatağı, göl.
// Tamamı koddan, sıfırdan üretilir (dışarıdan görsel yok) ve rastgelelik sabittir: aynı boyut hep aynı manzara.
// Tarayıcıya bağlı değildir; renkleri bir piksel dizisine yazar. Testler: tests/sky.test.mjs

import type { RGB, Sky } from '../../shared/sky';

export class Raster {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8ClampedArray<ArrayBuffer>;
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }
  set(x: number, y: number, c: RGB, alpha = 255) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (Math.floor(x) + Math.floor(y) * this.w) * 4;
    const d = this.data;
    if (alpha >= 255 || d[i + 3] === 0) {
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = alpha;
      return;
    }
    const k = alpha / 255;
    d[i] += (c[0] - d[i]) * k;
    d[i + 1] += (c[1] - d[i + 1]) * k;
    d[i + 2] += (c[2] - d[i + 2]) * k;
    d[i + 3] = Math.max(d[i + 3], alpha);
  }
  /** Suyun yeri (1 şelale · 2 göl); yalnızca yer katmanında dolu */
  mask?: Uint8Array;
  opaque(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.data[(x + y * this.w) * 4 + 3] === 255;
  }
}

// ── Sabit sözde rastgele ────────────────────────────────────────────────────
export function hash(x: number, y: number, seed = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2147483647 - 58);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const ease = (t: number) => t * t * (3 - 2 * t);
export function noise(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = ease(x - xi);
  const v = ease(y - yi);
  const a = hash(xi, yi, seed);
  const b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed);
  const d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, y: number, seed = 0) => noise(x, y, seed) * 0.6 + noise(x * 2.1, y * 2.1, seed + 7) * 0.28 + noise(x * 4.3, y * 4.3, seed + 13) * 0.12;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** −0,5…0,5 sıralı titreşim: renk geçişleri piksel dokulu olur. */
export const dither = (x: number, y: number) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16 - 0.5;

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const lerp = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const ramp = (list: readonly RGB[], i: number) => list[Math.max(0, Math.min(list.length - 1, Math.floor(i)))];

// ── Yerleşim ────────────────────────────────────────────────────────────────
export interface WorldLayout {
  w: number;
  h: number;
  horizon: number;
  fall: { x: number; top: number; ledge: number; base: number; half: number; wide: number };
  cliff: { left: number; top: number };
  pond: { x: number; y: number; rx: number; ry: number };
}

export function worldLayout(w: number, h: number): WorldLayout {
  const wide = w / h > 0.9;
  const unit = Math.min(w, h);
  const horizon = Math.round(h * (wide ? 0.4 : 0.385));
  const x = Math.round(w * (wide ? 0.75 : 0.78));
  const top = horizon - Math.round(unit * 0.015);
  const base = horizon + Math.round(unit * (wide ? 0.21 : 0.29));
  const half = Math.max(3, Math.round(unit * 0.045));
  return {
    w,
    h,
    horizon,
    cliff: { left: x - Math.round(unit * 0.13), top: horizon - Math.round(unit * 0.085) },
    fall: { x, top, ledge: Math.round(top + (base - top) * 0.46), base, half, wide: half + Math.max(2, Math.round(unit * 0.02)) },
    pond: {
      x: x - Math.round(unit * (wide ? 0.13 : 0.17)),
      y: base + Math.round(unit * (wide ? 0.06 : 0.075)),
      rx: Math.round(unit * (wide ? 0.4 : 0.38)),
      ry: Math.max(5, Math.round(unit * (wide ? 0.075 : 0.09))),
    },
  };
}

// ── Gökyüzü ─────────────────────────────────────────────────────────────────
const SUN_CORE = hex('#FFF6C9');
const SUN_EDGE = hex('#FFD978');
const MOON = [hex('#FFFBEA'), hex('#E3E4D6'), hex('#BFC6CC')] as const;
const RAINBOW = ['#FF6B6B', '#FFA94D', '#FFE066', '#69DB7C', '#4DABF7', '#9775FA'].map(hex);

export interface SkyOptions {
  /** Ay evresi (0 yeni · 0,5 dolunay) */
  phase: number;
  /** Gün tamamlandıysa gündüz gökkuşağı */
  rainbow: boolean;
}

export function bodySpot(L: WorldLayout, b: { x: number; alt: number }) {
  // En tepede bile üst kartların altında kalır: parlak disk yazının arkasına girmez.
  const travel = L.horizon - (L.h * 0.2 + Math.min(L.w, L.h) * 0.12);
  return { x: Math.round(b.x * L.w), y: Math.round(L.horizon - b.alt * travel) };
}

const BANDS = 18;

export function paintSky(L: WorldLayout, sky: Sky, o: SkyOptions): Raster {
  const r = new Raster(L.w, L.h);
  const sun = sky.sun && bodySpot(L, sky.sun);
  const unit = Math.min(L.w, L.h);
  const glow = unit * 0.62;
  for (let y = 0; y < L.h; y++) {
    for (let x = 0; x < L.w; x++) {
      const t = Math.min(1, y / (L.horizon + 6));
      const q = Math.max(0, Math.min(1, Math.round(t * BANDS + dither(x, y) * 0.9) / BANDS));
      let c = q < 0.55 ? lerp(sky.top, sky.mid, q / 0.55) : lerp(sky.mid, sky.low, (q - 0.55) / 0.45);
      if (sun) {
        const d = Math.hypot(x - sun.x, (y - sun.y) * 1.05) / glow;
        if (d < 1) {
          const k = Math.round(((1 - d) ** 2 * 0.75 + dither(x, y) * 0.07) * 9) / 9;
          if (k > 0) c = lerp(c, SUN_EDGE, Math.min(0.8, k));
        }
      }
      r.set(x, y, c);
    }
  }
  if (o.rainbow && sky.sun && sky.stars === 0) {
    const cx = L.fall.x - Math.round(unit * 0.3);
    const cy = L.horizon + 4;
    const R = Math.round(unit * 0.4);
    for (let y = 0; y < cy; y++) {
      for (let x = cx - R - 1; x <= cx + R + 1; x++) {
        const k = Math.floor((R - Math.hypot(x - cx, y - cy)) / Math.max(1, unit / 130));
        if (k >= 0 && k < RAINBOW.length) r.set(x, y, RAINBOW[k], 105);
      }
    }
  }
  for (const s of starList(L)) {
    const a = sky.stars * s.glow;
    if (a > 0.12) r.set(s.x, s.y, [255, 255, 255], Math.round(a * 235));
  }
  if (sky.stars > 0.35) paintPlanet(r, Math.round(L.w * 0.82), Math.round(L.horizon * 0.56), Math.max(2.4, unit * 0.026), sky);
  if (sun) {
    const R = Math.max(6, Math.round(unit * 0.075));
    for (let y = -R; y <= R; y++)
      for (let x = -R; x <= R; x++) {
        const d = Math.hypot(x, y);
        if (d <= R - 0.3) r.set(sun.x + x, sun.y + y, d < R * 0.72 ? SUN_CORE : SUN_EDGE);
      }
  }
  if (sky.moon) paintMoon(r, bodySpot(L, sky.moon), Math.max(5, Math.round(unit * 0.062)), o.phase, sky);
  return r;
}

function paintMoon(r: Raster, at: { x: number; y: number }, R: number, phase: number, sky: Sky) {
  const shown = Math.min(1, Math.max(0, (sky.stars - 0.02) * 3));
  if (shown <= 0) return;
  for (let y = -R * 2; y <= R * 2; y++)
    for (let x = -R * 2; x <= R * 2; x++) {
      const d = Math.hypot(x, y) / R;
      if (d > 1 && d < 2) {
        const k = (2 - d) * 0.22 + dither(at.x + x, at.y + y) * 0.1;
        if (k > 0.06) r.set(at.x + x, at.y + y, MOON[1], Math.round(k * 150 * shown));
      }
    }
  const c = Math.cos(phase * Math.PI * 2);
  for (let y = -R; y <= R; y++) {
    const half = Math.sqrt(Math.max(0, (R - 0.3) ** 2 - y * y));
    for (let x = -Math.floor(half); x <= Math.floor(half); x++) {
      // Aydınlık taraf: büyürken sağ, küçülürken sol.
      const lit = phase < 0.5 ? x > half * c : x < -half * c;
      const crater = noise((x + 40) * 0.42, (y + 40) * 0.42, 5);
      if (lit) r.set(at.x + x, at.y + y, crater > 0.64 ? MOON[2] : crater > 0.5 ? MOON[1] : MOON[0], Math.round(255 * shown));
      else r.set(at.x + x, at.y + y, [78, 92, 130], Math.round(110 * shown));
    }
  }
}

function paintPlanet(r: Raster, cx: number, cy: number, R: number, sky: Sky) {
  const a = Math.round(255 * Math.min(1, (sky.stars - 0.35) * 2));
  const ring = (front: boolean) => {
    for (let i = 0; i < 120; i++) {
      const t = (i / 120) * Math.PI * 2;
      const y = Math.sin(t) * R * 0.5 + Math.cos(t) * R * 0.5;
      if (Math.sin(t) > 0 === front) r.set(Math.round(cx + Math.cos(t) * R * 2), Math.round(cy + y), hex('#E9C58A'), a);
    }
  };
  ring(false);
  for (let y = -Math.ceil(R); y <= R; y++)
    for (let x = -Math.ceil(R); x <= R; x++)
      if (Math.hypot(x, y) <= R) r.set(cx + x, cy + y, Math.abs(y) < R * 0.25 ? hex('#C98B6B') : x + y > R * 0.5 ? hex('#7C5570') : hex('#B5748A'), a);
  ring(true);
}

export function starList(L: WorldLayout) {
  const n = Math.round((L.w * L.horizon) / 130);
  return Array.from({ length: n }, (_, i) => ({
    x: Math.floor(hash(i, 1, 3) * L.w),
    y: Math.floor(hash(i, 2, 3) ** 1.3 * L.horizon * 0.95),
    glow: 0.35 + hash(i, 3, 3) * 0.65,
  }));
}

// ── Bulutlar ────────────────────────────────────────────────────────────────
/** Yatayda kendini tekrar eden bulut şeridi. depth: 0 uzak … 1 yakın */
export function paintClouds(L: WorldLayout, sky: Sky, depth: number, gloom: number): Raster {
  const w = L.w + 48;
  const r = new Raster(w, L.h);
  const unit = Math.min(L.w, L.h);
  const seed = 20 + Math.round(depth * 10);
  const count = Math.max(2, Math.round((w / unit) * (depth > 0.5 ? 1.5 : 2.8)));
  const light = lerp(sky.cloud, [96, 106, 122], gloom * 0.7);
  const shade = lerp(sky.cloudShade, [62, 70, 88], gloom * 0.7);
  const mid = lerp(light, shade, 0.5);
  for (let i = 0; i < count; i++) {
    const size = unit * (0.085 + 0.035 * depth) * (0.7 + hash(i, 1, seed) * 0.8);
    const cx = ((i + 0.25 + hash(i, 2, seed) * 0.5) / count) * w;
    const cy = L.horizon * (depth > 0.5 ? 0.16 + hash(i, 3, seed) * 0.42 : 0.52 + hash(i, 3, seed) * 0.3);
    const puffs = Array.from({ length: 7 }, (_, k) => {
      const u = k / 6 - 0.5;
      const pr = size * (0.28 + 0.42 * (1 - (u * 2) ** 2) * (0.6 + hash(i * 9 + k, 4, seed) * 0.6));
      return { x: cx + u * size * 2.5, y: cy - pr * 0.4, r: pr };
    });
    const floor = Math.round(cy + size * 0.1);
    for (let y = Math.floor(cy - size); y <= floor; y++)
      for (let x = Math.floor(cx - size * 2); x <= cx + size * 2; x++) {
        let best = -1;
        for (const p of puffs) best = Math.max(best, 1 - Math.hypot(x - p.x, y - p.y) / p.r);
        if (best <= 0) continue;
        if (y >= floor - 1 && hash(x >> 1, 9, seed + i) < 0.35) continue;
        const v = (floor - y) / size + dither(x, y) * 0.28 - (best < 0.12 ? -0.18 : 0);
        const c = v > 0.52 ? light : v > 0.24 ? mid : shade;
        r.set(((x % w) + w) % w, y, c, depth > 0.5 ? 225 : 190);
      }
  }
  return r;
}

// ── Yer ─────────────────────────────────────────────────────────────────────
const GRASS = ['#DDF2AC', '#C9E796', '#B2D982', '#99CA70', '#7FB961', '#67A554', '#51904A', '#3F7A43', '#30633B', '#244D33', '#1B3B2B'].map(hex);
const ROCK = ['#D0B795', '#B59A7C', '#988069', '#7C6759', '#62514B', '#4A3E3F', '#383136'].map(hex);
export const WATER = ['#E3FAF6', '#B4EBEA', '#83D5DB', '#58BBC9', '#3C9DB2', '#2E829B', '#256B86'].map(hex);
const SAND = ['#E2D3A2', '#C4B184', '#94865F'].map(hex);
const FAR = ['#B3CCD4', '#A2BFC9'].map(hex);
const NEAR = ['#8FB6A3', '#7CA691'].map(hex);

export interface LandOptions {
  /** Çiçek sayısı (günün ilerlemesiyle artar) */
  flowers: number;
  colors: readonly RGB[];
}

// Çayır üst üste binen tepelerden kurulur: at = derinlik (0 ufuk … 1 ön), tone = GRASS sırası.
// En öndeki tepe güneşlidir: saydam kartların koyu yazısı üzerinde okunur kalır.
const HILLS = [
  { at: 0, tone: 3.4, deep: 1.5, amp: 0.012, seed: 2, freq: 0.05 },
  { at: 0.13, tone: 3.9, deep: 1.5, amp: 0.03, seed: 5, freq: 0.032 },
  { at: 0.33, tone: 4.1, deep: 1.3, amp: 0.034, seed: 8, freq: 0.027 },
  { at: 0.56, tone: 3.1, deep: 0, amp: 0.028, seed: 11, freq: 0.022 },
] as const;

export function hillTop(L: WorldLayout, k: number, x: number): number {
  const q = HILLS[k];
  const depth = L.h - L.horizon;
  const a = q.amp * depth * 2;
  return Math.round(L.horizon + q.at * depth + Math.sin(x * q.freq + q.seed) * a * 0.6 + (noise(x * q.freq * 1.7, 3, q.seed) - 0.5) * a);
}

export function paintLand(L: WorldLayout, o: LandOptions): Raster {
  const r = new Raster(L.w, L.h);
  const unit = Math.min(L.w, L.h);
  paintRidges(L, r, unit);
  paintMeadow(L, r);
  paintCliff(L, r, unit);
  paintPond(L, r);
  paintFallBed(L, r);
  const wet = wetMask(L);
  const before = r.data.slice();
  paintBoulders(L, r, unit);
  paintBushes(L, r, unit);
  paintTufts(L, r, unit);
  for (const f of flowerList(L, o.flowers)) {
    const c = o.colors[f.kind % Math.max(1, o.colors.length)] ?? GRASS[0];
    r.set(f.x, f.y + 1, GRASS[5]);
    if (f.big) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) r.set(f.x + dx, f.y + dy, c);
    r.set(f.x, f.y, f.big ? [255, 224, 102] : c);
  }
  // Taş, çalı ya da ot suyun önündeyse orada su akmaz.
  for (let i = 0; i < wet.length; i++) {
    const k = i * 4;
    if (wet[i] && (before[k] !== r.data[k] || before[k + 1] !== r.data[k + 1] || before[k + 2] !== r.data[k + 2])) wet[i] = 0;
  }
  r.mask = wet;
  return r;
}

/** Uzak tepeler ve ağaç çizgisi: soluk, alçak; derinlik verir. */
function paintRidges(L: WorldLayout, r: Raster, unit: number) {
  for (const [seed, amp, lift, tones, wood] of [
    [31, 0.11, 0.02, FAR, 0],
    [37, 0.05, 0.004, NEAR, 2.6],
  ] as const) {
    const ridge = (x: number) =>
      L.horizon - Math.round(unit * (lift + amp * fbm((x / unit) * 2.6, 1, seed) ** 1.3) + wood * (0.5 + 0.5 * noise(x * 0.45, 7, seed)));
    for (let x = 0; x < L.w; x++) {
      const top = ridge(x);
      for (let y = top; y < L.horizon + 10; y++) {
        const lit = y - top < 2 + dither(x, y) * 2 || noise(x * 0.1, y * 0.2, seed) + dither(x, y) * 0.3 > 0.66;
        r.set(x, y, lit ? tones[0] : tones[1]);
      }
    }
  }
}

function paintMeadow(L: WorldLayout, r: Raster) {
  for (let k = 0; k < HILLS.length; k++) {
    const q = HILLS[k];
    for (let x = 0; x < L.w; x++) {
      const top = hillTop(L, k, x);
      const end = k + 1 < HILLS.length ? Math.max(top + 1, hillTop(L, k + 1, x) + 2) : L.h;
      const span = k + 1 < HILLS.length ? Math.max(8, end - top) : L.h - top;
      for (let y = top; y < Math.min(L.h, end); y++) {
        const t = (y - top) / span;
        // Ön tepe aşağı indikçe güneşe çıkar
        const sun = k === 3 ? Math.min(1, t * 2) * 1.5 : 0;
        // Sırt ışık alır, etek koyulaşır; geniş bulut gölgesi ve otlak bantları
        const crest = y - top < 2 ? -1.1 : y - top < 5 ? -0.5 : 0;
        const patch = (fbm(x * 0.022 + k * 9, y * 0.06, 4 + k) - 0.5) * (k === 3 ? 1.7 : 2.4);
        const band = (noise(x * 0.07 + k * 3, y * 0.42, 14 + k) - 0.5) * 1.1;
        // Dikey ot çizgileri: sütun başına kayan kısa şeritler
        const blade = hash(x, Math.floor((y + hash(x, k, 15) * 5) / (2 + k * 0.6)), 16 + k);
        const grass = blade > 0.8 ? -0.75 : blade < 0.2 ? 0.75 : 0;
        r.set(x, y, ramp(GRASS, q.tone + q.deep * t * t - sun + crest + patch + band + grass * (k === 3 ? 0.5 : 1) + dither(x, y) * 0.5 + 0.5));
      }
    }
  }
}

const cliffTopAt = (L: WorldLayout, x: number) => {
  const u = Math.min(1, Math.max(0, (x - L.cliff.left) / Math.max(1, L.w * 0.5 - (L.cliff.left - L.w * 0.5))));
  const rise = L.fall.top - L.cliff.top;
  return Math.round(L.fall.top - ease(u) * rise - 1 + (noise(x * 0.11, 1, 51) - 0.5) * 4);
};
const cliffBaseAt = (L: WorldLayout, x: number) => {
  const d = x - L.fall.x;
  const unit = Math.min(L.w, L.h);
  // Solda eriyip çayıra karışır, sağda göl kıyısı boyunca öne iner
  const slope = d < 0 ? -(Math.min(1, -d / (L.fall.x - L.cliff.left)) ** 1.7) * (L.fall.base - L.fall.top) * 0.95 : Math.min(1, d / (unit * 0.3)) ** 1.4 * unit * 0.07;
  return Math.round(L.fall.base + slope + (noise(x * 0.2, 2, 52) - 0.5) * 3);
};
const inCliff = (L: WorldLayout, x: number, y: number) => x >= L.cliff.left && y >= cliffTopAt(L, x) - 3 && y <= cliffBaseAt(L, x) + 2;
const shore = (L: WorldLayout, x: number, y: number) => {
  const p = L.pond;
  return ((x - p.x) / p.rx) ** 2 + ((y - p.y) / p.ry) ** 2 + (noise(x * 0.12, y * 0.2, 61) - 0.5) * 0.34;
};
export const inWater = (L: WorldLayout, x: number, y: number) => shore(L, x, y) <= 1.3;

/** Doğal kaya: yamuk, dikey iri bloklar; ışık sol üstten, yalnızca blok altları koyu. */
function stone(x0: number, y0: number, cw: number, ch: number): number {
  const x = x0 + (noise(x0 * 0.13, y0 * 0.13, 151) - 0.5) * cw * 1.1;
  const y = y0 + (noise(x0 * 0.1, y0 * 0.12, 152) - 0.5) * ch * 1.1 + (x0 % 64) * 0.22;
  let d1 = 99;
  let d2 = 99;
  let bx = 0;
  let by = 0;
  let id = 0;
  const gx = Math.floor(x / cw);
  const gy = Math.floor(y / ch);
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const px = (gx + i + 0.1 + hash(gx + i, gy + j, 54) * 0.8) * cw;
      const py = (gy + j + 0.1 + hash(gx + i, gy + j, 55) * 0.8) * ch;
      const d = Math.max(Math.abs(x - px) / cw, Math.abs(y - py) / ch) * 0.6 + Math.hypot((x - px) / cw, (y - py) / ch) * 0.4;
      if (d < d1) {
        d2 = d1;
        d1 = d;
        bx = px;
        by = py;
        id = hash(gx + i, gy + j, 56);
      } else if (d < d2) d2 = d;
    }
  const face = ((x - bx) / cw) * 1.1 + ((y - by) / ch) * 1.5;
  const crack = d2 - d1 < 0.07 ? (face > 0 ? 1.5 : 0.5) : 0;
  return 2.3 + (id - 0.5) * 1.1 + face + crack + (fbm(x0 * 0.2, y0 * 0.3, 153) - 0.5) * 1.6;
}

/** Kayalığın solunda çayırdan yükselen çimenli yamaç: kaya havada başlamaz. */
function paintShoulder(L: WorldLayout, r: Raster, unit: number) {
  const len = unit * 0.34;
  const x1 = L.cliff.left + unit * 0.06;
  const foot = L.fall.base - unit * 0.02;
  for (let x = Math.floor(x1 - len); x <= x1; x++) {
    const u = ease(Math.max(0, Math.min(1, (x - (x1 - len)) / len)));
    const top = Math.round(L.horizon + 6 + (cliffTopAt(L, L.cliff.left) - L.horizon - 6) * u + (noise(x * 0.14, 4, 161) - 0.5) * 3);
    const end = Math.round(top + (foot - top) * u + (noise(x * 0.2, 5, 162) - 0.5) * 4);
    for (let y = top; y < end; y++) {
      const t = (y - top) / Math.max(1, foot - top);
      const blade = hash(x, (y + Math.floor(hash(x, 2, 163) * 4)) >> 1, 164);
      r.set(x, y, ramp(GRASS, 3 + t * 3 + u * 0.4 - (y - top < 2 ? 1 : 0) + (fbm(x * 0.06, y * 0.12, 165) - 0.5) * 2 + (blade > 0.8 ? -0.8 : blade < 0.2 ? 0.8 : 0) + dither(x, y) * 0.5));
    }
  }
}

function paintCliff(L: WorldLayout, r: Raster, unit: number) {
  const cw = Math.max(7, unit * 0.075);
  const ch = Math.max(8, unit * 0.1);
  paintShoulder(L, r, unit);
  for (let x = L.cliff.left; x < L.w; x++) {
    const top = cliffTopAt(L, x);
    const base = cliffBaseAt(L, x);
    const cap = 3 + Math.floor(noise(x * 0.16, 2, 53) * 4) + (hash(x, 1, 53) > 0.6 ? 1 : 0);
    for (let y = top - 2; y <= base; y++) {
      const t = (y - top) / Math.max(1, base - top);
      // Basamak: iki teras arasında gölgeli girinti
      const step = Math.abs(y - L.fall.ledge - Math.round((noise(x * 0.08, 5, 58) - 0.5) * 6));
      let c = ramp(ROCK, stone(x, y, cw, ch) + t * 1.1 + (step < 2 ? 1 : 0) + dither(x, y) * 0.6);
      if (y < top + cap) c = ramp(GRASS, 2.2 + (y - top) * 0.75 + (hash(x, y, 59) - 0.5) * 1.6);
      else if (y < top + cap + 2) c = ROCK[5];
      else if (noise(x * 0.13, y * 0.16, 57) > 0.68) c = ramp(GRASS, 5.4 + dither(x, y) * 2 + t);
      r.set(x, y, c);
    }
  }
}

function paintPond(L: WorldLayout, r: Raster) {
  const p = L.pond;
  const f = L.fall;
  for (let y = p.y - p.ry - 4; y <= p.y + p.ry + 5; y++)
    for (let x = p.x - p.rx - 5; x <= p.x + p.rx + 5; x++) {
      const d = shore(L, x, y);
      if (d > 1.3) continue;
      if (d > 1.16) r.set(x, y, y < p.y ? ramp(ROCK, 4 + dither(x, y) * 2) : ramp(GRASS, 5.6 + dither(x, y) * 1.6));
      else if (d > 1) r.set(x, y, y < p.y - p.ry * 0.35 ? ramp(ROCK, 3.4 + dither(x, y) * 1.6) : ramp(SAND, (d - 1) * 14 + dither(x, y)));
      else {
        // Derin orta, sığ kıyı; yatay dalgacık ve şelalenin yansıması
        const ripple = (noise(x * 0.09, y * 0.85, 62) - 0.5) * 1.7;
        const mirror = Math.max(0, 1 - Math.abs(x - f.x) / (f.wide * 1.6)) * (1 - (y - p.y + p.ry) / (p.ry * 2)) * 2.6;
        r.set(x, y, ramp(WATER, 4.6 - d * d * 2 + ripple - mirror + dither(x, y) * 0.7));
      }
    }
}

/** Akışın yarı genişliği: dudakta dar, kenarı düzensiz, dibe doğru hafif açılır. */
export function fallHalf(L: WorldLayout, y: number): number {
  const f = L.fall;
  const low = y >= f.ledge;
  const from = low ? f.ledge : f.top;
  const t = (y - from) / Math.max(1, (low ? f.base : f.ledge) - from);
  return Math.round((low ? f.wide : f.half) - (t < 0.12 ? 1 : 0) + t * t * 1.6);
}

function wetMask(L: WorldLayout): Uint8Array {
  const m = new Uint8Array(L.w * L.h);
  const f = L.fall;
  for (let y = L.fall.top - 1; y < Math.min(L.h, L.pond.y + L.pond.ry + 6); y++)
    for (let x = 0; x < L.w; x++) {
      if (y <= f.base + 2 && Math.abs(x - f.x) <= fallHalf(L, y) + ((y >> 1) % 3 === 0 && x !== f.x ? hash(y >> 1, x < f.x ? 5 : 6, 62) > 0.5 ? 0 : -1 : 0)) m[x + y * L.w] = 1;
      else if (Math.abs(x - L.pond.x) <= L.pond.rx + 5 && Math.abs(y - L.pond.y) <= L.pond.ry + 4 && shore(L, x, y) <= 1) m[x + y * L.w] = 2;
    }
  return m;
}

/** Şelale yatağı: iki basamak (canlı akış üstüne çizilir). */
function paintFallBed(L: WorldLayout, r: Raster) {
  const f = L.fall;
  for (let y = f.top - 1; y <= f.base + 3; y++) {
    const half = fallHalf(L, y);
    const wob = hash(y >> 1, 5, 62) > 0.6 ? 1 : 0;
    for (let x = -half - wob - 1; x <= half + 1; x++) {
      const edge = half - Math.abs(x);
      const flow = hash(f.x + x, (y + Math.floor(hash(x, 3, 63) * 9)) >> 3, 64) * 1.6;
      r.set(f.x + x, y, edge < 0 ? ROCK[5] : edge < 1 ? WATER[4] : ramp(WATER, 1.4 + flow));
    }
  }
  for (let x = -f.wide; x <= f.wide; x++) {
    if (Math.abs(x) <= f.half && hash(x, 1, 65) > 0.3) r.set(f.x + x, f.ledge, WATER[0]);
    if (hash(x, 2, 65) > 0.25) r.set(f.x + x, f.base + 2, WATER[0]);
  }
}

const SHADOW: RGB = [18, 44, 52];
/** Yuvarlak taş: üstte ışık, altta gölge ve zemine düşen yumuşak koyuluk. */
function boulder(r: Raster, cx: number, cy: number, rx: number, ry: number, seed: number) {
  for (let y = -ry; y <= ry; y++)
    for (let x = -rx; x <= rx; x++) {
      const d = (x / rx) ** 2 + (y / ry) ** 2 + (hash(x, y, seed) - 0.5) * 0.2;
      if (d > 1.02) continue;
      r.set(cx + x, cy + y, ramp(ROCK, 2.4 + (x / rx) * 0.9 + (y / ry) * 1.7 + dither(cx + x, cy + y) * 0.7));
    }
  for (let x = -rx; x <= rx; x++) if (hash(x, 1, seed) < 0.8) r.set(cx + x, cy + ry + 1, SHADOW, 105);
}

function paintBoulders(L: WorldLayout, r: Raster, unit: number) {
  const f = L.fall;
  const p = L.pond;
  const s = Math.max(1, unit / 130);
  const at = (x: number, y: number, rx: number, ry: number, seed: number) => boulder(r, Math.round(x), Math.round(y), Math.max(1, Math.round(rx * s)), Math.max(1, Math.round(ry * s)), seed);
  at(f.x - f.wide - 5 * s, f.base + 2 * s, 5, 4, 141);
  at(f.x - f.wide - 11 * s, f.base + 4 * s, 3, 2, 142);
  at(f.x + f.wide + 5 * s, f.base + 2 * s, 5, 4, 143);
  at(f.x + f.wide + 12 * s, f.base + 6 * s, 6, 4, 144);
  at(f.x + f.half + 4 * s, f.ledge + 1 * s, 3, 2, 145);
  at(f.x - f.half - 4 * s, f.ledge + 1 * s, 3, 2, 146);
  at(p.x - p.rx * 0.86, p.y + p.ry * 0.5, 3, 2, 147);
  at(p.x - p.rx * 0.6, p.y + p.ry * 0.96, 2, 1, 148);
  at(p.x + p.rx * 0.45, p.y + p.ry * 0.98, 4, 2, 149);
}

/** Çalılar: uzakta ufuk çizgisinde, yakında kayalık üstünde. */
function paintBushes(L: WorldLayout, r: Raster, unit: number) {
  const bush = (cx: number, cy: number, R: number, tone: number, seed: number) => {
    for (let y = -R; y <= 1; y++)
      for (let x = -R - 1; x <= R + 1; x++) {
        const d = (x / (R + 1)) ** 2 + (y / R) ** 2 + (hash(x, y, seed) - 0.5) * 0.45;
        if (d <= 1) r.set(cx + x, cy + y, ramp(GRASS, tone + 1 + (x / R) * 0.7 + (y / R) * 1.4 + (hash(cx + x, cy + y, 73) - 0.5) * 1.8));
      }
  };
  const n = Math.round((L.w / unit) * 8);
  for (let i = 0; i < n; i++) {
    const x = Math.round(hash(i, 1, 71) * L.w);
    if (x > L.cliff.left - 4) continue;
    const y = L.horizon + 2 + Math.round(hash(i, 2, 71) * unit * 0.05);
    bush(x, y, Math.max(2, Math.round(unit * (0.016 + hash(i, 3, 71) * 0.02))), 4.6, 72 + i);
  }
  const m = Math.round((L.w - L.cliff.left) / Math.max(8, unit * 0.1));
  for (let i = 0; i < m; i++) {
    const x = Math.round(L.cliff.left + ((i + 0.3 + hash(i, 5, 71) * 0.5) / m) * (L.w - L.cliff.left));
    if (Math.abs(x - L.fall.x) < L.fall.half + 4) continue;
    bush(x, cliffTopAt(L, x), Math.max(2, Math.round(unit * (0.018 + hash(i, 6, 71) * 0.026))), 4, 90 + i);
  }
}

/** Ot kümeleri: öne geldikçe büyür; üç telli, ucu açık renkli. */
function paintTufts(L: WorldLayout, r: Raster, unit: number) {
  const near = hillTop(L, 3, L.w / 2);
  const n = Math.round((L.w * (L.h - L.horizon)) / 88);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(hash(i, 1, 41) * L.w);
    const y = L.horizon + 6 + Math.floor(hash(i, 2, 41) * (L.h - L.horizon - 6));
    if (inWater(L, x, y) || inCliff(L, x, y) || (Math.abs(x - L.fall.x) < L.fall.wide + unit * 0.06 && y < L.fall.base + 8)) continue;
    const d = (y - L.horizon) / (L.h - L.horizon);
    const tall = 1 + Math.round(d * (2 + hash(i, 3, 41) * 2.4) * Math.max(1, unit / 180));
    const sunny = y > near;
    const root = ramp(GRASS, sunny ? 3.6 : 6 - d);
    const tip = ramp(GRASS, sunny ? 1.2 : 2.8 + (1 - d));
    for (let k = 0; k < tall; k++) r.set(x, y - k, k > tall * 0.5 ? tip : root);
    if (tall > 1) {
      r.set(x - 1, y - tall + 2, tip);
      r.set(x - 1, y, root);
    }
    if (tall > 2) {
      r.set(x + 1, y, root);
      r.set(x + 1, y - 1, root);
      r.set(x + 2, y - tall + 2, tip);
    }
  }
}

export function flowerList(L: WorldLayout, n: number) {
  const out: { x: number; y: number; kind: number; big: boolean }[] = [];
  for (let i = 0; out.length < n && i < n * 4; i++) {
    const x = Math.floor(hash(i, 1, 91) * L.w);
    const y = L.horizon + 10 + Math.floor(hash(i, 2, 91) * (L.h - L.horizon - 10) * 0.9);
    if (inWater(L, x, y) || inCliff(L, x, y)) continue;
    out.push({ x, y, kind: Math.floor(hash(i, 3, 91) * 97), big: y > L.horizon + (L.h - L.horizon) * 0.22 });
  }
  return out;
}
