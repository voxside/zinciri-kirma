// Metal zincir halkaları: katmanlı SVG ile gölge, kenar, metal gövde ve ışık çizgisi.
// Halkalar gerçekten iç içe geçer: dar halkanın uzak yarısı komşunun arkasında, yakın yarısı önünde çizilir.
// Tamamı durağandır; kare başına maliyeti yoktur.

import { G, LinearGradient, Path, Stop } from 'react-native-svg';

import type { Theme, ThemeMode } from '@/constants/theme';
import { tintHex } from '@/shared/palette';
import { useTheme } from '@/theme/theme-context';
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

export function MetalGradients({ prefix }: { prefix: string }) {
  const metals = metalsOf(useTheme());
  return (
    <>
      {(Object.keys(metals) as MetalName[]).map((n) => (
        <LinearGradient key={n} id={`${prefix}-${n}`} x1="0" y1="0" x2="1" y2="1">
          {metals[n].stops.map((c, i) => (
            <Stop key={i} offset={[0, 0.28, 0.46, 0.68, 1][i]} stopColor={c} />
          ))}
        </LinearGradient>
      ))}
    </>
  );
}

interface WireProps {
  d: string;
  width: number;
  metal: MetalName;
  mode: ThemeMode;
  prefix: string;
  opacity?: number;
  /** Seri ışıltısı (0..1) */
  heat?: number;
  heatColor?: string;
}

/** Tek bir tel parçası: gölge → kenar → metal → ışık. */
export function Wire({ d, width: w, metal, mode, prefix, opacity = 1, heat = 0, heatColor }: WireProps) {
  const m = metalOf(useTheme(), metal);
  const dull = metal === 'iron' || metal === 'rust';
  return (
    <G opacity={opacity} fill="none">
      {heat > 0 && heatColor
        ? [3.4, 2.7, 2, 1.5].map((k) => (
            <Path key={k} d={d} stroke={heatColor} strokeOpacity={0.055 * heat} strokeWidth={w * k} />
          ))
        : null}
      <Path d={d} stroke="#000" strokeOpacity={mode === 'night' ? 0.35 : 0.14} strokeWidth={w + 1.5} transform={`translate(${w * 0.12} ${w * 0.22})`} />
      <Path d={d} stroke={m.edge} strokeWidth={w} />
      <Path d={d} stroke={`url(#${prefix}-${metal})`} strokeWidth={w * 0.82} />
      <Path
        d={d}
        stroke="#fff"
        strokeOpacity={dull ? 0.22 : 0.7}
        strokeWidth={Math.max(0.6, w * 0.15)}
        strokeLinecap="round"
        transform={`translate(${-w * 0.16} ${-w * 0.16})`}
      />
    </G>
  );
}

// ── Geometri ────────────────────────────────────────────────────────────────
export interface Link {
  day: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  w: number;
  opacity: number;
  /** Yandan görünen dar halka mı? */
  narrow: boolean;
}

const r1 = (n: number) => n.toFixed(1);

/** Elipsin tam çevresi. */
export const fullPath = (l: Link) =>
  `M ${r1(l.cx)} ${r1(l.cy - l.ry)} A ${r1(l.rx)} ${r1(l.ry)} 0 0 1 ${r1(l.cx)} ${r1(l.cy + l.ry)} A ${r1(l.rx)} ${r1(l.ry)} 0 0 1 ${r1(l.cx)} ${r1(l.cy - l.ry)} Z`;

function arc(l: Link, from: number, to: number): string {
  const p = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${r1(l.cx + l.rx * Math.cos(a))} ${r1(l.cy + l.ry * Math.sin(a))}`;
  };
  return `M ${p(from)} A ${r1(l.rx)} ${r1(l.ry)} 0 ${to - from > 180 ? 1 : 0} 1 ${p(to)}`;
}

/**
 * Dar halkanın sol (uzak) / sağ (yakın) yarısı. Yakın yarı iki uçta biraz taşar ki ek yeri görünmesin;
 * hooked: büyük halkaya takılan uç, telin altından dolanıp görünür.
 */
export const halfPath = (l: Link, side: 'far' | 'near', hooked = false) =>
  side === 'far' ? arc(l, 90, 270) : arc(l, -102, hooked ? 123 : 102);

/** Kopmuş halka: iki parça, aralarında boşluk. Parçalar hafif açılır. */
export const brokenPaths = (l: Link): { d: string; rotate: number }[] =>
  l.narrow
    ? [
        { d: arc(l, 118, 252), rotate: -5 },
        { d: arc(l, -58, 62), rotate: 5 },
      ]
    : [
        { d: arc(l, 62, 222), rotate: -6 },
        { d: arc(l, 250, 392), rotate: 6 },
      ];

/** Kopma yerleri (kor burada yanar). */
export function gapPoints(l: Link): { x: number; y: number }[] {
  return (l.narrow ? [90, 277] : [47, 236]).map((deg) => {
    const a = (deg * Math.PI) / 180;
    return { x: l.cx + l.rx * Math.cos(a), y: l.cy + l.ry * Math.sin(a) };
  });
}

/**
 * Büyük halkanın tepesinden yukarı (geriye) doğru küçülen, birbirine geçmiş halkalar.
 * `top`: büyük halkanın telinin alt kenarı; ilk halka buraya takılır.
 */
export function layoutLinks(days: string[], cx: number, top: number, scale: number): Link[] {
  const out: Link[] = [];
  let hook = top;
  for (let i = 0; i < days.length; i++) {
    const base = 96 * scale * Math.pow(0.87, i);
    const narrow = i % 2 === 0;
    const w = Math.max(1.6, base * 0.115);
    const ry = base * 0.43;
    const rx = base * (narrow ? 0.19 : 0.36);
    // Alt iç kenar, önceki halkanın telinin altına geçer.
    const cy = hook + w / 2 - ry;
    if (cy - ry < 2) break;
    out.push({ day: days[i], cx, cy, rx, ry, w, narrow, opacity: Math.max(0.4, 1 - i * 0.045) });
    hook = cy - ry + w * 1.5;
  }
  return out;
}
