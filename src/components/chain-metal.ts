// Zincir halkalarının metal renkleri (gün durumuna göre altın, gümüş, buz, pas). Piksel halka ve sahne kullanır.

import type { Theme, ThemeMode } from '@/constants/theme';
import { tintHex } from '@/shared/palette';
import type { ChainStatus } from '@/types/models';

export type MetalName = 'gold' | 'silver' | 'ice' | 'rust' | 'iron' | 'steel';

interface Metal {
  edge: string;
  /** Telin kesitinde gölgeden ışığa, tekrar gölgeye */
  stops: [string, string, string, string, string];
}

const METALS: Record<ThemeMode, Record<MetalName, Metal>> = {
  night: {
    gold: { edge: '#4E2F00', stops: ['#8A5600', '#F2B33D', '#FFF1BF', '#E39A1E', '#7A4A00'] },
    silver: { edge: '#2A343D', stops: ['#55636F', '#B9C6CF', '#FFFFFF', '#93A4B0', '#465460'] },
    ice: { edge: '#0B4450', stops: ['#1F7C8B', '#7FE3EE', '#F0FEFF', '#4FC3D1', '#176775'] },
    rust: { edge: '#2B0F0A', stops: ['#4A1D15', '#8E432F', '#C0725A', '#6E3023', '#3F1811'] },
    iron: { edge: '#071C23', stops: ['#12343F', '#2A5663', '#4C7F8B', '#234B57', '#0F2C36'] },
    steel: { edge: '#04262B', stops: ['#0C4A4D', '#1F8F8B', '#A5F3E8', '#17827E', '#0A3F43'] },
  },
  day: {
    gold: { edge: '#8A5A00', stops: ['#C27F0A', '#FFC24A', '#FFF6D6', '#F2A52B', '#A96C05'] },
    silver: { edge: '#6A7883', stops: ['#8B9AA5', '#CBD6DD', '#FFFFFF', '#AAB9C3', '#74838F'] },
    ice: { edge: '#2F8B99', stops: ['#4FB3C0', '#A9EDF4', '#FFFFFF', '#79D5DF', '#3C9AA7'] },
    rust: { edge: '#6B3527', stops: ['#8C4A38', '#BE7660', '#E5AE9B', '#A35A45', '#743A2B'] },
    iron: { edge: '#92BDB7', stops: ['#A3CBC5', '#C6E3DE', '#F3FBF9', '#B4D7D1', '#98C3BD'] },
    steel: { edge: '#0B6E6A', stops: ['#0F8580', '#3FC2B9', '#E2FFFB', '#22A8A0', '#0B7671'] },
  },
};

const cache = new WeakMap<Theme, Record<MetalName, Metal>>();

/** Seçilen ana renge göre metaller. Altın, gümüş, buz ve pas anlam taşıdığı için değişmez. */
function metalsOf(t: Theme): Record<MetalName, Metal> {
  const hit = cache.get(t);
  if (hit) return hit;
  const { tint } = t;
  const base = METALS[t.mode];
  const dye = (m: Metal): Metal =>
    tint ? { edge: tintHex(m.edge, tint), stops: m.stops.map((c) => tintHex(c, tint)) as Metal['stops'] } : m;
  const out = { ...base, iron: dye(base.iron), steel: dye(base.steel) };
  cache.set(t, out);
  return out;
}

export const metalOf = (t: Theme, name: MetalName) => metalsOf(t)[name];

export function metalForStatus(s: ChainStatus | 'none'): MetalName {
  switch (s) {
    case 'full':
      return 'gold';
    case 'saved':
      return 'silver';
    case 'frozen':
      return 'ice';
    case 'broken':
      return 'rust';
    default:
      return 'iron';
  }
}
