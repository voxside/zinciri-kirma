// Renk seçenekleri: temel temanın turkuaz ve turuncu tonları OKLCH'de döndürülür.
// Açıklık korunduğu için okunabilirlik her seçenekte temel temaya yakın kalır. Testler: tests/settings.test.mjs

/** Temel temaya göre dönüş (derece) ve doygunluk çarpanı. */
export interface Tint {
  hue: number;
  chroma: number;
}

export const PRIMARIES = {
  turkuaz: { label: 'Turkuaz', hue: 0, chroma: 1 },
  mavi: { label: 'Mavi', hue: 60, chroma: 1.1 },
  mor: { label: 'Mor', hue: 110, chroma: 1 },
  gul: { label: 'Gül', hue: 170, chroma: 1 },
  yesil: { label: 'Yeşil', hue: -40, chroma: 1.05 },
  grafit: { label: 'Grafit', hue: 0, chroma: 0.12 },
} as const;

export const ACCENTS = {
  turuncu: { label: 'Turuncu', hue: 0, chroma: 1 },
  altin: { label: 'Altın', hue: 35, chroma: 0.9 },
  mercan: { label: 'Mercan', hue: -25, chroma: 0.95 },
  pembe: { label: 'Pembe', hue: -60, chroma: 0.95 },
  lila: { label: 'Lila', hue: -110, chroma: 0.75 },
  yesil: { label: 'Yeşil', hue: 80, chroma: 0.9 },
} as const;

export type PrimaryId = keyof typeof PRIMARIES;
export type AccentId = keyof typeof ACCENTS;

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function oklabToLin(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** #RRGGBB rengini döndürür; ekranda gösterilemeyen tonlarda doygunluğu azaltır. */
export function tintHex(hex: string, tint: Tint): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex) || (tint.hue === 0 && tint.chroma === 1)) return hex;
  const [r, g, b] = rgb(hex).map(toLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const h = Math.atan2(B, A) + (tint.hue * Math.PI) / 180;
  let c = Math.hypot(A, B) * tint.chroma;
  let out = oklabToLin(L, c * Math.cos(h), c * Math.sin(h));
  for (let i = 0; i < 24 && out.some((x) => x < -0.0005 || x > 1.0005); i++) {
    c *= 0.92;
    out = oklabToLin(L, c * Math.cos(h), c * Math.sin(h));
  }
  return (
    '#' +
    out
      .map((x) => Math.round(Math.min(1, Math.max(0, toSrgb(Math.max(0, x)))) * 255).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/** WCAG karşıtlık oranı. */
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = rgb(hex).map(toLin);
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
