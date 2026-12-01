// Piksel dünyanın durağan çizimi: gökyüzü, bulutlar, dağlar, çayır, kayalık, şelale yatağı, göl, kulübe, ağaçlar.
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
const dither = (x: number, y: number) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16 - 0.5;

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const lerp = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const ramp = (list: readonly RGB[], i: number) => list[Math.max(0, Math.min(list.length - 1, Math.floor(i)))];

// ── Yerleşim ────────────────────────────────────────────────────────────────
export interface WorldLayout {
  w: number;
  h: number;
  horizon: number;
  fall: { x: number; top: number; ledge: number; base: number; half: number; wide: number };
  cliff: { x: number; half: number; top: number; base: number };
  pond: { x: number; y: number; rx: number; ry: number };
  house: { x: number; y: number };
}

export function worldLayout(w: number, h: number): WorldLayout {
  const wide = w / h > 0.9;
  const horizon = Math.round(h * (wide ? 0.46 : 0.42));
  const unit = Math.min(w, h);
  const half = Math.round(unit * (wide ? 0.34 : 0.4));
  const x = Math.round(w * (wide ? 0.78 : 0.86));
  const top = horizon - Math.round(unit * 0.07);
  const base = horizon + Math.round(unit * 0.17);
  const fw = Math.max(3, Math.round(unit * 0.032));
  return {
    w,
    h,
    horizon,
    cliff: { x, half, top, base },
    fall: { x, top: top + 2, ledge: Math.round(top + (base - top) * 0.45), base, half: fw, wide: fw + Math.max(2, Math.round(unit * 0.016)) },
    pond: { x: x - Math.round(half * 0.12), y: base + Math.round(unit * 0.035), rx: Math.round(half * 0.8), ry: Math.max(4, Math.round(unit * 0.055)) },
    house: { x: Math.round(w * (wide ? 0.16 : 0.12)), y: horizon + Math.round(unit * 0.07) },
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
  return { x: Math.round(b.x * L.w), y: Math.round(L.horizon - b.alt * L.horizon * (L.w > L.h ? 0.62 : 0.52)) };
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
    const cx = L.fall.x - Math.round(L.cliff.half * 0.75);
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
const GREENS = ['#A3CF75', '#86BC62', '#6BA953', '#539449', '#3F7E40', '#306A39', '#235532', '#19432B', '#113224'].map(hex);
const ROCK = ['#B39B7F', '#97806A', '#7B6756', '#5F4F47', '#463A38'].map(hex);
const WATER = ['#CFF5F2', '#8FDDE0', '#5BBFCB', '#3C9DB2', '#2B7C95'].map(hex);
const FAR = ['#A9C4CF', '#93B3C1'].map(hex);
const NEAR = ['#7FA79A', '#6C968A'].map(hex);

export interface LandOptions {
  /** Çiçek sayısı (günün ilerlemesiyle artar) */
  flowers: number;
  colors: readonly RGB[];
}

const meadowTop = (L: WorldLayout, x: number) => L.horizon + Math.round(Math.sin(x * 0.05 + 1) * 1.6 + (noise(x * 0.06, 3, 2) - 0.5) * 5);

export function paintLand(L: WorldLayout, o: LandOptions): Raster {
  const r = new Raster(L.w, L.h);
  const unit = Math.min(L.w, L.h);

  // Dağlar
  for (const [seed, amp, lift, tones] of [
    [31, 0.2, 0.05, FAR],
    [37, 0.12, 0.015, NEAR],
  ] as const) {
    const ridge = (x: number) => L.horizon - Math.round(unit * (lift + amp * fbm((x / unit) * 3.2, 1, seed) ** 1.4));
    for (let x = 0; x < L.w; x++) {
      const top = ridge(x);
      const rising = ridge(x + 2) < top;
      for (let y = top; y < L.horizon + 8; y++) r.set(x, y, rising !== (noise(x * 0.09, y * 0.16, seed) + dither(x, y) * 0.25 > 0.72) ? tones[0] : tones[1]);
    }
  }

  // Çayır: uzakta açık, yakında koyu; tepecik bantları ve ot dokusu
  for (let x = 0; x < L.w; x++) {
    for (let y = meadowTop(L, x); y < L.h; y++) {
      const d = (y - L.horizon) / (L.h - L.horizon);
      const roll = Math.sin(y * (0.3 - d * 0.18) + Math.sin(x * 0.03 + d * 4) * 1.8) * 0.55;
      const tuft = (fbm(x * 0.09, y * 0.2, 4) - 0.5) * 3 + (hash(x, y >> 1, 6) - 0.5) * 0.7;
      r.set(x, y, ramp(GREENS, 0.8 + d * 6.4 + roll + tuft + dither(x, y) * 0.8));
    }
  }

  paintCliff(L, r);
  paintPond(L, r);
  paintTrees(L, r, unit);
  paintHouse(L, r);

  // Ot kümeleri
  const tufts = Math.round((L.w * (L.h - L.horizon)) / 90);
  for (let i = 0; i < tufts; i++) {
    const x = Math.floor(hash(i, 1, 41) * L.w);
    const y = L.horizon + 6 + Math.floor(hash(i, 2, 41) * (L.h - L.horizon - 6));
    if (inWater(L, x, y) || inCliff(L, x, y)) continue;
    const d = (y - L.horizon) / (L.h - L.horizon);
    const tall = 1 + Math.round(d * 3 * hash(i, 3, 41));
    const c = ramp(GREENS, 0.4 + d * 6 + (hash(i, 4, 41) > 0.5 ? 2 : -1.4));
    for (let k = 0; k < tall; k++) r.set(x, y - k, c);
    if (tall > 1) r.set(x + (hash(i, 5, 41) > 0.5 ? 1 : -1), y - tall + 1, c);
  }
  for (const f of flowerList(L, o.flowers)) {
    const c = o.colors[f.kind % Math.max(1, o.colors.length)] ?? GREENS[0];
    r.set(f.x, f.y + 1, GREENS[4]);
    if (f.big) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) r.set(f.x + dx, f.y + dy, c);
    r.set(f.x, f.y, f.big ? [255, 224, 102] : c);
  }
  return r;
}

const cliffTopAt = (L: WorldLayout, x: number) => {
  const u = Math.abs(x - L.cliff.x) / L.cliff.half;
  return Math.round(L.cliff.top + u ** 2.2 * (L.horizon - L.cliff.top + 10) + (noise(x * 0.14, 1, 51) - 0.5) * 6);
};
const cliffBaseAt = (L: WorldLayout, x: number) => {
  const u = Math.abs(x - L.cliff.x) / L.cliff.half;
  return Math.round(L.cliff.base - u ** 1.6 * (L.cliff.base - L.horizon - 12) + (noise(x * 0.2, 2, 52) - 0.5) * 5);
};
const inCliff = (L: WorldLayout, x: number, y: number) =>
  Math.abs(x - L.cliff.x) <= L.cliff.half && y >= cliffTopAt(L, x) - 2 && y <= cliffBaseAt(L, x) + 1;
export const inWater = (L: WorldLayout, x: number, y: number) => {
  const p = L.pond;
  return ((x - p.x) / (p.rx + 2)) ** 2 + ((y - p.y) / (p.ry + 2)) ** 2 <= 1;
};

function paintCliff(L: WorldLayout, r: Raster) {
  for (let x = L.cliff.x - L.cliff.half; x <= L.cliff.x + L.cliff.half; x++) {
    const top = cliffTopAt(L, x);
    const base = cliffBaseAt(L, x);
    const cap = 2 + Math.floor(hash(x >> 1, 1, 53) * 3);
    for (let y = top; y <= base; y++) {
      // Kaya blokları: sütun ve katman gürültüsü, çatlaklar koyu
      const col = noise(x * 0.2, y * 0.05, 54);
      const block = noise(x * 0.11 + y * 0.02, y * 0.22, 55);
      const depth = (y - top) / Math.max(1, base - top);
      const crack = Math.abs(col - 0.5) < 0.045 ? 1.6 : 0;
      let c = ramp(ROCK, block * 2.6 + depth * 1.4 + crack + dither(x, y) * 0.7);
      if (y < top + cap) c = ramp(GREENS, 1 + (y - top) * 0.9 + (x < L.cliff.x ? 0 : 0.8));
      else if (block > 0.66 && hash(x >> 1, y >> 1, 56) < 0.3) c = GREENS[4]; // yosun
      r.set(x, y, c);
    }
  }
  // Dökülen taşlar
  for (let i = 0; i < 16; i++) {
    const x = Math.round(L.cliff.x + (hash(i, 1, 57) - 0.5) * L.cliff.half * 2);
    const y = cliffBaseAt(L, x) + Math.floor(hash(i, 2, 57) * 4);
    r.set(x, y, ROCK[2]);
    r.set(x + 1, y, ROCK[3]);
    r.set(x, y - 1, ROCK[1]);
  }
}

function paintPond(L: WorldLayout, r: Raster) {
  const p = L.pond;
  for (let y = p.y - p.ry - 2; y <= p.y + p.ry + 2; y++)
    for (let x = p.x - p.rx - 3; x <= p.x + p.rx + 3; x++) {
      const wob = (noise(x * 0.15, y * 0.2, 61) - 0.5) * 0.35;
      const d = ((x - p.x) / p.rx) ** 2 + ((y - p.y) / p.ry) ** 2 + wob;
      if (d > 1.22) continue;
      if (d > 1) r.set(x, y, y < p.y ? ROCK[3] : GREENS[6]);
      else r.set(x, y, ramp(WATER, 1.2 + d * 2.2 + (y - p.y) / p.ry + dither(x, y) * 0.8));
    }
  // Şelale yatağı (canlı akış üstüne çizilir)
  const f = L.fall;
  for (let y = f.top; y <= f.base + 2; y++) {
    const half = y < f.ledge ? f.half : f.wide;
    const wob = hash(y >> 1, 5, 62) > 0.6 ? 1 : 0;
    for (let x = f.x - half - wob; x <= f.x + half; x++) r.set(x, y, Math.abs(x - f.x) === half ? WATER[3] : WATER[2]);
  }
}

function paintTrees(L: WorldLayout, r: Raster, unit: number) {
  const list = Array.from({ length: Math.round((L.w / unit) * 7) }, (_, i) => ({
    x: Math.round(hash(i, 1, 71) * L.w),
    y: L.horizon + 2 + Math.round(hash(i, 2, 71) * unit * 0.08),
    s: 0.6 + hash(i, 3, 71) * 0.6,
    pine: hash(i, 4, 71) > 0.5,
  })).sort((a, b) => a.y - b.y);
  for (const tree of list) {
    if (Math.abs(tree.x - L.cliff.x) < L.cliff.half * 0.85 || Math.abs(tree.x - L.house.x) < 9) continue;
    const R = Math.max(2, Math.round(unit * 0.03 * tree.s));
    for (let k = 0; k < R; k++) r.set(tree.x, tree.y - k, hex('#5A4332'));
    const base = tree.y - R + 1;
    if (tree.pine) {
      const tall = R * 3;
      for (let k = 0; k < tall; k++) {
        const half = Math.floor(((tall - k) / tall) * R * 0.9 + (k % 3 === 0 ? 0.9 : 0));
        for (let x = -half; x <= half; x++) r.set(tree.x + x, base - k, ramp(GREENS, x < 0 ? 4.5 : 6));
      }
    } else {
      for (let y = -R; y <= R; y++)
        for (let x = -R - 1; x <= R + 1; x++) {
          if ((x / (R + 1)) ** 2 + (y / R) ** 2 > 1.05 - hash(x, y, tree.x) * 0.25) continue;
          r.set(tree.x + x, base - R + y + 1, ramp(GREENS, 3.6 + (x + y) / R + dither(x, y)));
        }
    }
  }
}

const HOUSE = [
  '.........KK...',
  '.........RR...',
  '....rrrrrRR...',
  '...rrrrrrrrr..',
  '..rrrRRRRRrrr.',
  '.rrRRRRRRRRRrr',
  'rrRRRRRRRRRRRr',
  '..wwwwwwwwww..',
  '..wWWwwdddww..',
  '..wWWwwddkww..',
  '..wwwwwdddww..',
  '..sssssdddss..',
];
const HOUSE_PAL: Record<string, RGB> = {
  K: hex('#6B5A55'),
  R: hex('#A8483A'),
  r: hex('#CB6B4D'),
  w: hex('#F2E2BF'),
  W: hex('#8FD3E8'),
  d: hex('#7A4E30'),
  k: hex('#FFC04D'),
  s: hex('#A08D78'),
};
export const HOUSE_W = 14;
export const HOUSE_H = HOUSE.length;

function paintHouse(L: WorldLayout, r: Raster) {
  const x0 = L.house.x - HOUSE_W / 2;
  const y0 = L.house.y - HOUSE_H;
  HOUSE.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = HOUSE_PAL[row[x]];
      if (c) r.set(x0 + x, y0 + y, c);
    }
  });
  // Kapıdan aşağı inen patika
  for (let k = 0; k < 14; k++) {
    const x = Math.round(x0 + 8 + Math.sin(k * 0.4) * 1.6 + k * 0.5);
    for (let j = 0; j <= 1 + Math.floor(k / 6); j++) r.set(x + j, L.house.y + k, hash(x + j, k, 81) < 0.75 ? hex('#C9AE7C') : hex('#A98F62'));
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
