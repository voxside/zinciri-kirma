// Günün saatine göre sahne ışığı: arka plan, fanus camı, su rengi ve canlılar aynı ışığı alır.
// Sabah sıcak ve pembemsi, gündüz aydınlık ve ferah, akşam turuncu-mor, gece soğuk ay ışığı. Geçişler yumuşaktır: iki
// anahtar saat arasında değerler doğrusal karışır, hiçbir zaman sıçramaz. Bağımlılıksız. Testler: tests/ambient.test.mjs

export type AmbientPhase = 'sabah' | 'gunduz' | 'aksam' | 'gece';
export const PHASE_LABEL: Record<AmbientPhase, string> = { sabah: 'Sabah', gunduz: 'Gündüz', aksam: 'Akşam', gece: 'Gece' };

type Rgba = readonly [number, number, number, number];
type Rgb = readonly [number, number, number];

export interface Ambient {
  phase: AmbientPhase;
  /** Arka planı karartan/soğutan katman (çarpma karışımı) */
  shade: Rgba;
  /** Arka plana ışık veren katman (ekran karışımı) */
  glow: Rgba;
  /** Su: yüzey, orta, dip */
  water: readonly [Rgb, Rgb, Rgb];
  /** Fanusun içindeki canlıların üstüne düşen ışık (çarpma karışımı) */
  vessel: Rgba;
  /** Cam yansımasının parlaklığı (0–1) */
  glare: number;
  /** Yıldızların görünürlüğü (0–1) */
  stars: number;
}

interface Key extends Omit<Ambient, 'phase'> {
  at: number;
  phase: AmbientPhase;
}

const NIGHT: Omit<Key, 'at'> = {
  phase: 'gece',
  shade: [22, 30, 78, 0.56],
  glow: [120, 140, 255, 0.06],
  water: [[127, 216, 232], [30, 110, 158], [11, 47, 92]],
  vessel: [36, 56, 128, 0.3],
  glare: 0.45,
  stars: 1,
};
const MORNING: Omit<Key, 'at'> = {
  phase: 'sabah',
  shade: [255, 196, 170, 0.12],
  glow: [255, 204, 160, 0.22],
  water: [[204, 246, 240], [69, 194, 214], [20, 112, 158]],
  vessel: [255, 196, 160, 0.08],
  glare: 0.85,
  stars: 0,
};
const DAY: Omit<Key, 'at'> = {
  phase: 'gunduz',
  shade: [255, 255, 255, 0],
  glow: [255, 252, 236, 0.16],
  water: [[185, 246, 244], [47, 182, 211], [15, 92, 147]],
  vessel: [255, 255, 255, 0],
  glare: 1,
  stars: 0,
};
const EVENING: Omit<Key, 'at'> = {
  phase: 'aksam',
  shade: [255, 142, 112, 0.3],
  glow: [255, 154, 96, 0.2],
  water: [[255, 215, 194], [60, 166, 200], [23, 63, 122]],
  vessel: [255, 142, 104, 0.12],
  glare: 0.75,
  stars: 0,
};
const DUSK: Omit<Key, 'at'> = { ...NIGHT, shade: [64, 52, 124, 0.46], glow: [167, 139, 250, 0.1], vessel: [80, 64, 150, 0.22], glare: 0.55, stars: 0.6 };
const DAWN: Omit<Key, 'at'> = { ...NIGHT, shade: [44, 42, 96, 0.44], glow: [255, 170, 140, 0.06], stars: 0.7 };

/** Anahtar saatler (gün dakikası). Aralar doğrusal karışır; 24:00 başa döner. */
const KEYS: readonly Key[] = [
  { at: 0, ...NIGHT },
  { at: 300, ...DAWN },
  { at: 390, ...MORNING },
  { at: 600, ...DAY },
  { at: 990, ...DAY },
  { at: 1110, ...EVENING },
  { at: 1200, ...DUSK },
  { at: 1290, ...NIGHT },
  { at: 1440, ...NIGHT },
];

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const round = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d;
const mixRgba = (a: Rgba, b: Rgba, k: number): Rgba => [Math.round(mix(a[0], b[0], k)), Math.round(mix(a[1], b[1], k)), Math.round(mix(a[2], b[2], k)), round(mix(a[3], b[3], k))];
const mixRgb = (a: Rgb, b: Rgb, k: number): Rgb => [Math.round(mix(a[0], b[0], k)), Math.round(mix(a[1], b[1], k)), Math.round(mix(a[2], b[2], k))];

/** Saatin evresi: sabah 05–10, gündüz 10–17, akşam 17–20:30, gece 20:30–05 */
export function phaseAt(minute: number): AmbientPhase {
  const m = ((minute % 1440) + 1440) % 1440;
  return m < 300 ? 'gece' : m < 600 ? 'sabah' : m < 1020 ? 'gunduz' : m < 1230 ? 'aksam' : 'gece';
}

/** Gün dakikasından (0–1439) sahne ışığı. */
export function ambientAt(minute: number): Ambient {
  const m = ((minute % 1440) + 1440) % 1440;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].at <= m) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const k = b.at === a.at ? 0 : (m - a.at) / (b.at - a.at);
  return {
    phase: phaseAt(m),
    shade: mixRgba(a.shade, b.shade, k),
    glow: mixRgba(a.glow, b.glow, k),
    water: [mixRgb(a.water[0], b.water[0], k), mixRgb(a.water[1], b.water[1], k), mixRgb(a.water[2], b.water[2], k)],
    vessel: mixRgba(a.vessel, b.vessel, k),
    glare: round(mix(a.glare, b.glare, k)),
    stars: round(mix(a.stars, b.stars, k)),
  };
}

export const css = (c: Rgba | Rgb) => (c.length === 4 ? `rgba(${c[0]},${c[1]},${c[2]},${c[3]})` : `rgb(${c[0]},${c[1]},${c[2]})`);
