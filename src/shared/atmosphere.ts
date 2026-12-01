// Cam görünümün atmosferi: günün dakikasından pürüzsüz gökyüzü tonları. Bağımlılıksız. Testler: tests/atmosphere.test.mjs
// Gündüz tonları aydınlık (koyu yazı), gece tonları derindir (açık yazı); hiçbir dakikada yazı okunmaz hale gelmez.

export type Tone = [top: string, mid: string, low: string];

interface Key {
  at: number;
  tone: Tone;
}

const DAY: Key[] = [
  { at: 360, tone: ['#9FD8E6', '#CDE9EE', '#FBE3CF'] },
  { at: 510, tone: ['#8FD3E8', '#BDE6F0', '#E6F6F6'] },
  { at: 780, tone: ['#8CC8F4', '#B9DEFA', '#E3F2FE'] },
  { at: 990, tone: ['#93C2E8', '#CBDDEB', '#FBE6C8'] },
  { at: 1080, tone: ['#F2B98A', '#FFCB96', '#FFE0B0'] },
  { at: 1140, tone: ['#EEA57C', '#FBB583', '#FFD0A2'] },
];

// 19:00 → 06:00 (gece yarısını aşar: 1440 eklenir)
const NIGHT: Key[] = [
  { at: 1140, tone: ['#2A1E3F', '#452740', '#612F30'] },
  { at: 1200, tone: ['#131A38', '#1F2747', '#33304F'] },
  { at: 1320, tone: ['#070D1F', '#0D1730', '#16233D'] },
  { at: 1710, tone: ['#070D1F', '#0D1730', '#16233D'] },
  { at: 1800, tone: ['#14203F', '#28314F', '#573E4B'] },
];

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
const mix = (a: string, b: string, k: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return hex(x.map((v, i) => v + (y[i] - v) * k));
};

/** minute: skyMinute çıktısı (görünümle uyumlu dakika). */
export function atmosphereAt(minute: number): { mode: 'day' | 'night'; tone: Tone } {
  const m = ((minute % 1440) + 1440) % 1440;
  const mode = m >= 360 && m < 1140 ? 'day' : 'night';
  const keys = mode === 'day' ? DAY : NIGHT;
  const x = mode === 'night' && m < 360 ? m + 1440 : m;
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].at <= x) i++;
  const [a, b] = [keys[i], keys[i + 1]];
  const k = Math.max(0, Math.min(1, (x - a.at) / (b.at - a.at)));
  return { mode, tone: [0, 1, 2].map((n) => mix(a.tone[n], b.tone[n], k)) as Tone };
}

/** Saydam beyaz cam, zemin üzerinde hangi renge gelir? (karşıtlık denetimi için) */
export function overWhite(base: string, alpha: number): string {
  return hex(rgb(base).map((v) => v + (255 - v) * alpha));
}
