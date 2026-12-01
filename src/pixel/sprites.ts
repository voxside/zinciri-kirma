// Zinciri Kırma'nın kendi piksel çizimleri (sıfırdan çizildi; dışarıdan görsel yoktur).

import { Grid } from './grid';

export type CatFace = 'sad' | 'calm' | 'happy' | 'joy';
export type PetFace = 'joy' | 'happy' | 'calm' | 'worried' | 'asleep';

const INK = '#35140A';

// ── Kedi: 24×20 (kenarlarda parıltı payı) ───────────────────────────────────
export const CAT_W = 24;
export const CAT_H = 20;
export interface CatCoat {
  /** Yalnızca pürüzsüz çizimde: parlak nokta */
  hi: string;
  o: string;
  d: string;
  l: string;
  p: string;
}
const CAT_PAL = { K: INK, o: '#FFA340', d: '#D9661A', l: '#FFE6BD', p: '#FF9AA8' };

const EARS_UP = ['..KK............KK..', '.KooK..........KooK.', '.KopoK........KopoK.', '.KoppoKKKKKKKKoppoK.', 'KoooooooddddoooooooK', 'KooooooooddooooooooK'];
const EARS_DOWN = ['....................', '....................', '......KKKKKKKK......', '...KKKooooooooKKK...', '..KoooooddddoooooK..', '.KoooooooddoooooooK.'];
/** Yana düşmüş kulak (sol; sağı aynası) */
const FLAP: [number, number, string][] = [[-1, 5, 'K'], [0, 5, 'K'], [-2, 6, 'K'], [-1, 6, 'o'], [0, 6, 'o'], [-2, 7, 'K'], [-1, 7, 'p'], [0, 7, 'o'], [1, 7, 'K'], [-2, 8, 'K'], [-1, 8, 'p'], [0, 8, 'p'], [1, 8, 'K'], [-1, 9, 'K'], [0, 9, 'K']];
const HEAD = [
  'KooooooooooooooooooK',
  'KooooooooooooooooooK',
  'KooooooooooooooooooK',
  'KooooooolllloooooooK',
  'KoooooollllllooooooK',
  '.KoooooollllooooooK.',
];
const BODY = ['..KKooooooooooooKK..', '...KolllllllllloK...', '...KoKllllllllKoK...', '....KK.KKKKKK.KK....'];
// Sevinçte patiler havada, gövde aynı
const BODY_JOY = ['KoKKooooooooooooKKoK', '.KKKolllllllllloKKK.', '....KllllllllllK....', '....KKKK....KKKK....'];

type P = readonly (readonly [number, number])[];
const mirror = (list: P): P => [...list, ...list.map(([x, y]) => [19 - x, y] as const)];

const EYES: Record<CatFace, (g: Grid, o: (l: P) => P) => void> = {
  // Yarı kapalı, iç köşesi kalkık üzgün göz + gözyaşı
  sad: (g, o) => {
    g.points(o(mirror([[4, 8], [5, 7], [6, 7]])), CAT_PAL.d);
    g.points(o(mirror([[4, 9], [5, 8], [6, 8], [5, 9], [6, 9]])), INK);
    g.points(o([[4, 10], [4, 11]]), '#8EEDF6');
  },
  calm: (g, o) => {
    g.points(o(mirror([[5, 7], [6, 7], [5, 8], [6, 8], [5, 9], [6, 9]])), INK);
    g.points(o([[5, 7], [13, 7]]), '#FFFFFF');
  },
  // İri, yukarı bakan, iki parıltılı göz
  happy: (g, o) => {
    g.points(o(mirror([[5, 5], [4, 6], [5, 6], [6, 6], [4, 7], [5, 7], [6, 7], [4, 8], [5, 8], [6, 8]])), INK);
    g.points(o([[4, 6], [5, 6], [13, 6], [14, 6]]), '#FFFFFF');
    g.points(o([[6, 8], [15, 8]]), '#8EEDF6');
  },
  joy: (g, o) => {
    g.points(o(mirror([[3, 8], [4, 7], [5, 6], [6, 7], [7, 8]])), INK);
    g.points(o(mirror([[1, 9], [2, 9], [3, 9], [1, 10], [2, 10], [3, 10]])), '#FF7A8A');
  },
};

const MOUTH: Record<CatFace, (g: Grid, o: (l: P) => P) => void> = {
  sad: (g, o) => void g.points(o([[8, 12], [9, 11], [10, 11], [11, 12]]), INK),
  calm: (g, o) => void g.points(o([[9, 11], [10, 11]]), INK),
  happy: (g, o) => void g.points(o([[7, 10], [8, 11], [9, 11], [10, 11], [11, 11], [12, 10]]), INK),
  joy: (g, o) => {
    g.points(o([[6, 10], [7, 10], [8, 10], [9, 10], [10, 10], [11, 10], [12, 10], [13, 10], [7, 11], [12, 11], [8, 12], [11, 12], [9, 13], [10, 13]]), INK);
    g.points(o([[8, 11], [9, 11], [10, 11], [11, 11]]), '#B3261E');
    g.points(o([[9, 12], [10, 12]]), '#FF9AA8');
  },
};

/** `girl`: kirpik ve fiyonk */
export function catGrid(face: CatFace, coat?: CatCoat, girl = false): Grid {
  const pal = coat ? { K: CAT_PAL.K, o: coat.o, d: coat.d, l: coat.l, p: coat.p } : CAT_PAL;
  const g = new Grid(CAT_W, CAT_H);
  const ox = 2;
  const oy = 2;
  const o = (l: P): P => l.map(([x, y]) => [x + ox, y + oy] as const);
  const ears = face === 'sad' ? EARS_DOWN : EARS_UP;
  g.rows(HEAD, pal, ox, oy + 6);
  g.rows(face === 'joy' ? BODY_JOY : BODY, pal, ox, oy + 12);
  g.rows(ears, pal, ox, oy);
  if (face === 'sad') for (const [x, y, k] of FLAP) g.points(o([[x, y], [19 - x, y]]), pal[k as keyof typeof CAT_PAL]);
  EYES[face](g, o);
  g.points(o([[9, 9], [10, 9]]), pal.p);
  MOUTH[face](g, o);
  if (girl) {
    g.points(o([[13, 1], [14, 2], [13, 3], [17, 1], [16, 2], [17, 3], [13, 2], [17, 2]]), '#FF6FA5');
    g.points(o([[15, 2]]), '#FFD1E3');
    if (face !== 'joy') g.points(o([[3, face === 'sad' ? 9 : 6], [16, face === 'sad' ? 9 : 6]]), INK);
  }
  return g;
}

/** Göz kırpma karesi (sakin ve mutlu yüzde). */
export function catBlinkGrid(face: CatFace, fur: string = CAT_PAL.o): Grid {
  const g = new Grid(CAT_W, CAT_H);
  const eyes = (n: P) => n.map(([x, y]) => [x + 2, y + 2] as const);
  g.points(eyes(mirror([[4, 6], [5, 6], [6, 6], [4, 7], [5, 7], [6, 7], [4, 8], [5, 8], [6, 8], [5, 9], [6, 9]])), fur);
  g.points(eyes(mirror([[4, 8], [5, 8], [6, 8]])), INK);
  return face === 'calm' || face === 'happy' ? g : new Grid(CAT_W, CAT_H);
}

/** Kutlama parıltıları: iki kare, sırayla yanıp söner. */
export const SPARK_SIZE = 64;
export function sparkGrid(frame: 0 | 1, colors: readonly string[]): Grid {
  const g = new Grid(SPARK_SIZE, SPARK_SIZE);
  const c = SPARK_SIZE / 2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2 + frame * 0.39;
    const r = 23 + ((i + frame) % 3) * 3;
    const x = Math.round(c + Math.cos(a) * r);
    const y = Math.round(c + Math.sin(a) * r);
    const col = colors[i % colors.length];
    g.set(x, y, col);
    if (i % 2 === frame) g.points([[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]], col).set(x, y, '#FFFFFF');
  }
  return g;
}

// ── Petler: 12×12 (üstte 2, altta 1 piksel pay) ─────────────────────────────
export const PET_SIZE = 12;

interface PetArt {
  rows: readonly string[];
  /** Ana renk (o) tür içinde tonlanır */
  pal: Record<string, string>;
  /** Gözler: sol ve sağ (tek piksel) */
  eyes: readonly [readonly [number, number], readonly [number, number]];
}

const ART: Record<string, PetArt> = {
  tilki: {
    rows: ['K........K', 'KoK....KoK', 'KooKKKKooK', 'KooooooooK', 'KooooooooK', 'KwwoooowwK', '.KwwKKwwK.', '..KwwwwK..', '...KKKK...'],
    pal: { o: '#E2512E', w: '#FFF3E6' },
    eyes: [[3, 4], [6, 4]],
  },
  kus: {
    rows: ['...KKKK...', '..KooooK..', '.KooooooK.', '.KooooooK.', 'KKoobbooKK', 'KdooooooDK', 'KddooooddK', '.KKooooKK.', '...KbbK...'],
    pal: { o: '#7AA7FF', d: '#4E78D6', D: '#4E78D6', b: '#FFC04D' },
    eyes: [[3, 3], [6, 3]],
  },
  kunduz: {
    rows: ['.KK....KK.', 'KooKKKKooK', 'KooooooooK', 'KooooooooK', 'KoollllooK', 'KollKKlloK', '.KolwwloK.', '..KKwwKK..', '...KKKK...'],
    pal: { o: '#A9693A', l: '#E3B583', w: '#FFFFFF' },
    eyes: [[3, 3], [6, 3]],
  },
  tavsan: {
    rows: ['..KK..KK..', '.KpoKKopK.', '.KpoKKopK.', '.KooooooK.', 'KooooooooK', 'KooooooooK', 'KoooppoooK', '.KooooooK.', '..KKKKKK..'],
    pal: { o: '#F6EEF4', p: '#FF9AB8' },
    eyes: [[2, 5], [7, 5]],
  },
  baykus: {
    rows: ['K........K', 'KKKKKKKKKK', 'KooooooooK', 'KwwwoowwwK', 'KwwwoowwwK', 'KwwwbbwwwK', 'KolololooK', '.KooooooK.', '..KbKKbK..'],
    pal: { o: '#9A7BE8', l: '#C9B6FF', w: '#FFF6E0', b: '#FFB627' },
    eyes: [[2, 4], [7, 4]],
  },
  kurbaga: {
    rows: ['.KKK..KKK.', 'KwwwKKwwwK', 'KwwwoowwwK', 'KooooooooK', 'KooooooooK', 'KoKooooKoK', 'KooKKKKooK', '.KolllloK.', '..KKKKKK..'],
    pal: { o: '#58B947', l: '#C9EFA6', w: '#FFFFFF' },
    eyes: [[2, 2], [7, 2]],
  },
  penguen: {
    rows: ['...KKKK...', '..KooooK..', '.KowoowoK.', '.KwwwwwwK.', '.KwwbbwwK.', 'KowwwwwwoK', 'KowwwwwwoK', '.KwwwwwwK.', '..bbKKbb..'],
    pal: { o: '#3F5A9E', w: '#FFFFFF', b: '#FFA226' },
    eyes: [[3, 3], [6, 3]],
  },
  kaplumbaga: {
    rows: ['...KKKK...', '..KodooK..', '.KodoodoK.', 'KoodoodooK', 'KKKKKKKKKK', '.KllllllK.', '.KllllllK.', '.KllllllK.', '..KKKKKK..'],
    pal: { o: '#17A398', d: '#0B6E6A', l: '#CFE8A8' },
    eyes: [[3, 6], [6, 6]],
  },
};

/** `tint`: aynı türden ikinci pet için ana rengi döndürür. */
export function petGrid(species: string, face: PetFace, tint: (hex: string) => string = (x) => x): Grid {
  const art = ART[species] ?? ART.tilki;
  const g = new Grid(PET_SIZE, PET_SIZE);
  const gray = (hex: string) => (face === 'asleep' ? mix(hex, '#7C8A90', 0.45) : face === 'worried' ? mix(hex, '#7C8A90', 0.22) : hex);
  const pal: Record<string, string> = { K: INK };
  for (const [k, v] of Object.entries(art.pal)) pal[k] = gray('odD'.includes(k) ? tint(v) : v);
  g.rows(art.rows, pal, 1, 2);
  for (const [i, [x, y]] of art.eyes.entries()) {
    const ex = x + 1;
    const ey = y + 2;
    const out = i === 0 ? -1 : 1;
    if (face === 'joy') g.points([[ex, ey - 1], [ex - 1, ey], [ex + 1, ey]], INK);
    else if (face === 'asleep') g.points([[ex, ey], [ex + out, ey]], INK);
    else if (face === 'worried') g.points([[ex, ey], [ex + out, ey + 1]], INK);
    else {
      g.points([[ex, ey], [ex, ey - 1]], INK);
      if (face === 'happy') g.set(ex, ey - 1, '#FFFFFF');
    }
  }
  if (face === 'joy') g.points([[0, 1], [11, 2]], '#FFD36B');
  if (face === 'asleep') g.points([[8, 0], [9, 0], [10, 0], [11, 0], [10, 1], [9, 2], [8, 3], [9, 3], [10, 3], [11, 3]], '#BFE9FF');
  if (face === 'worried') g.points([[11, 3], [11, 4]], '#8EEDF6');
  return g;
}

function mix(a: string, b: string, k: number): string {
  const n = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(n(a, i) * (1 - k) + n(b, i) * k).toString(16).padStart(2, '0')).join('')}`;
}

// ── Alev: 3 kare yerine 2 kare, kademeye göre yükseklik ─────────────────────
export function flameGrid(w: number, h: number, frame: 0 | 1, colors: readonly [string, string, string]): Grid {
  const g = new Grid(w, h);
  const tongues = 5;
  for (let x = 0; x < w; x++) {
    const u = x / (w - 1);
    const arch = Math.sin(u * Math.PI) ** 0.7;
    const wave = 0.68 + 0.32 * Math.sin(u * tongues * Math.PI * 2 + frame * 2.1 + 0.6);
    const top = Math.round(h * arch * wave);
    for (let k = 0; k < top; k++) {
      const v = k / Math.max(1, top);
      g.set(x, h - 1 - k, v < 0.3 ? colors[2] : v < 0.68 ? colors[1] : colors[0]);
    }
  }
  // Kopan kıvılcımlar
  for (let i = 0; i < 5; i++) g.set(Math.round(w * (0.18 + 0.16 * i)), Math.round(h * 0.1 + ((i * 7 + frame * 5) % Math.max(2, Math.round(h * 0.25)))), colors[1]);
  return g;
}

// ── Küçük simgeler ──────────────────────────────────────────────────────────
export const coinGrid = () =>
  new Grid(8, 8).rows(['..KKKK..', '.KyyyyK.', 'KywyyydK', 'KywyyydK', 'KyyyyydK', 'KyyyyddK', '.KddddK.', '..KKKK..'], { K: '#7A4A00', y: '#FFB627', w: '#FFF1BF', d: '#E08A00' });
export const alertGrid = (color: string) => new Grid(3, 7).rows(['KKK', 'KKK', 'KKK', 'KKK', '...', 'KKK', 'KKK'], { K: color });

// ── Sandık: 16×14 ───────────────────────────────────────────────────────────
const CHEST_PAL: Record<string, Record<string, string>> = {
  wood: { o: '#B8763A', d: '#8A5224', h: '#E0A468', m: '#FFB627', w: '#FFF1BF' },
  silver: { o: '#B9C6CF', d: '#7F909C', h: '#FFFFFF', m: '#2DD4BF', w: '#E2FFFB' },
  gold: { o: '#FFB627', d: '#D98200', h: '#FFF1BF', m: '#E2512E', w: '#FFFFFF' },
};
const CHEST_SHUT = ['................', '................', '..KKKKKKKKKKKK..', '.KhhhhhhhhhhhhK.', 'KhoooooooooooooK', 'KooooooooooooodK', 'KooooooooooooodK', 'KKKKKKmmmmKKKKKK', 'KooooKmwwmKoooKK', 'KoooooKmmKooodKK', 'KooooooKKoooodKK', 'KooooooooooooodK', 'KddddddddddddddK', 'KKKKKKKKKKKKKKKK'];
const CHEST_OPEN = ['..KKKKKKKKKKKK..', '.KhhhhhhhhhhhhK.', 'KooooooooooooodK', 'KooooooooooooodK', 'KKKKKKKKKKKKKKKK', 'K.yyw.yyy.wyy..K', 'KyywyyyyyyyyywyK', 'KKKKKKmmmmKKKKKK', 'KooooKmwwmKooodK', 'KoooooKmmKoooooK', 'KooooooKKoooooKK', 'KooooooooooooodK', 'KddddddddddddddK', 'KKKKKKKKKKKKKKKK'];
export const chestGrid = (kind: string, open: boolean) =>
  new Grid(16, 14).rows(open ? CHEST_OPEN : CHEST_SHUT, { ...(CHEST_PAL[kind] ?? CHEST_PAL.wood), K: INK, y: '#FFD24A' });
