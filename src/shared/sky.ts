// Gökyüzü saati: günün dakikasından renkler, ışık, güneş ve ay konumu. Bağımlılıksız.
// Aynı dakika her cihazda aynı gökyüzünü verir. Testler: tests/sky.test.mjs

export type RGB = readonly [number, number, number];

export interface SkyColors {
  top: RGB;
  mid: RGB;
  low: RGB;
  cloud: RGB;
  cloudShade: RGB;
  /** Yer yüzeyine çarpan ışık (0..1) */
  light: RGB;
  /** Yıldız görünürlüğü 0..1 */
  stars: number;
}

/** x: 0 sol … 1 sağ · alt: 0 ufuk … 1 tepe (ufkun altında eksi) */
export interface Body {
  x: number;
  alt: number;
}

export interface Sky extends SkyColors {
  sun: Body | null;
  moon: Body | null;
}

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const key = (at: number, top: string, mid: string, low: string, cloud: string, shade: string, light: RGB, stars: number) => ({
  at,
  colors: { top: hex(top), mid: hex(mid), low: hex(low), cloud: hex(cloud), cloudShade: hex(shade), light, stars } as SkyColors,
});

const NIGHT = ['#050B24', '#0B1B3D', '#1B335A', '#3A4A78', '#1E2A52'] as const;
const KEYS = [
  key(0, ...NIGHT, [0.34, 0.42, 0.64], 1),
  key(270, '#0A1230', '#15264C', '#2C4470', '#45527E', '#232F58', [0.36, 0.43, 0.64], 0.9),
  key(345, '#2A3768', '#7A6A9A', '#F0A987', '#E8B7A8', '#7C6A96', [0.72, 0.62, 0.66], 0.25),
  key(400, '#5C8FC4', '#A9C6DA', '#FFD9A8', '#FFEBD6', '#C9B4B8', [0.95, 0.86, 0.76], 0),
  key(510, '#6FB1DD', '#A8D3E6', '#DFF1EA', '#FFFFFF', '#BFD6DE', [1, 0.98, 0.94], 0),
  key(780, '#4FA3DC', '#8CC9EA', '#D6F0F2', '#FFFFFF', '#B8D3E0', [1, 1, 1], 0),
  key(1000, '#5FA6D2', '#A5CDDF', '#F0E6C4', '#FFF8E6', '#CDBFB4', [1, 0.95, 0.86], 0),
  key(1095, '#5A6FB0', '#D98F8A', '#FFB25E', '#FFCF9E', '#B97C86', [1, 0.76, 0.6], 0),
  key(1145, '#2E2F6E', '#8A4F86', '#F07A55', '#D98A86', '#5C4480', [0.72, 0.52, 0.58], 0.15),
  key(1215, '#0E1740', '#25305F', '#4B4A7C', '#55588C', '#2B3160', [0.42, 0.46, 0.66], 0.8),
  key(1440, ...NIGHT, [0.34, 0.42, 0.64], 1),
];

export const DAY_MIN = 1440;
export const SUN_RISE = 340;
export const SUN_SET = 1150;
export const MOON_RISE = 1130;
export const MOON_SET = 370;

const wrap = (m: number) => ((m % DAY_MIN) + DAY_MIN) % DAY_MIN;
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

function arc(m: number, rise: number, set: number): Body | null {
  const span = wrap(set - rise);
  const p = wrap(m - rise) / span;
  if (p > 1) return null;
  return { x: 0.08 + 0.84 * p, alt: Math.sin(Math.PI * p) * 1.06 - 0.06 };
}

/** Günün dakikası (0–1439; kesirli olabilir). */
export function skyAt(minute: number): Sky {
  const m = wrap(minute);
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].at <= m) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const k = (m - a.at) / (b.at - a.at);
  const c = a.colors;
  const d = b.colors;
  return {
    top: mix(c.top, d.top, k),
    mid: mix(c.mid, d.mid, k),
    low: mix(c.low, d.low, k),
    cloud: mix(c.cloud, d.cloud, k),
    cloudShade: mix(c.cloudShade, d.cloudShade, k),
    light: mix(c.light, d.light, k),
    stars: c.stars + (d.stars - c.stars) * k,
    sun: arc(m, SUN_RISE, SUN_SET),
    moon: arc(m, MOON_RISE, MOON_SET),
  };
}

export const isDaylight = (minute: number) => wrap(minute) >= 360 && wrap(minute) < 1140;

/** Görünüm elle gündüze/akşama sabitlenmişse gökyüzü de ona uyar (12 saat kaydırılır, akmaya devam eder). */
export function skyMinute(minute: number, mode: 'day' | 'night'): number {
  return isDaylight(minute) === (mode === 'day') ? wrap(minute) : wrap(minute + 720);
}

/** İki dakika arasındaki en kısa yön (−720…720): saat değişince gökyüzü oraya kayar. */
export function skyDelta(from: number, to: number): number {
  const d = wrap(to - from);
  return d > 720 ? d - DAY_MIN : d;
}

const SYNODIC = 29.530588;
/** Ayın evresi: 0 yeni ay · 0,5 dolunay. */
export function moonPhase(date: Date): number {
  const days = (date.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86_400_000;
  return (((days / SYNODIC) % 1) + 1) % 1;
}
