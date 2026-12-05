// Zinciri Kırma'nın kendi piksel çizimleri (sıfırdan çizildi; dışarıdan görsel yoktur). Ana karakter ve ilgi alanı
// canlıları her görünümde aynı vektör çizimdir (src/glass/sea-art.tsx).

import { Grid } from './grid';

const INK = '#35140A';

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
