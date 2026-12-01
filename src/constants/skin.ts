// Tasarım grameri: köşe, kenar, gölge ve yazı ölçeği. Üç "deri" vardır:
//   glass   — saydam cam: ince ışık kenarı, büyük köşe; bulanıklık yalnızca açılır panellerde (performans)
//   pixel   — keskin köşe, kalın kenar, bulanıklıksız basamaklı gölge, eş aralıklı başlık ve sayı
//   classic — uygulamanın önceki yumuşak görünümü
// Bileşenler sabit sayı yazmaz; temadan okur: t.r.md · t.round(14) · t.edge(1) · t.step(3) · t.type.title
// Bağımlılıksız. Testler: tests/skin.test.mjs

export type Look = 'glass' | 'pixel' | 'classic';

/** Piksel ızgarasının birimi: kenar ve gölge bunun katıdır. */
export const UNIT = 2;

/** Ana ekran dışındaki sekmelerde manzarayı örten zemin (kart dışı yazılar okunaklı kalsın). */
export const VEIL = { day: 0.9, night: 0.86 } as const;

interface Radii {
  sm: number;
  md: number;
  lg: number;
  xl: number;
  pill: number;
}

export interface TypeStyle {
  fontSize: number;
  lineHeight: number;
  fontWeight: '500' | '600' | '700' | '800' | '900';
  fontFamily?: string;
  letterSpacing?: number;
}

export type TypeName = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption' | 'num';

export interface Surface {
  boxShadow?: string;
  /** Yalnızca web; iOS/Android bu alanları yok sayar */
  clipPath?: string;
  backdropFilter?: string;
}

/** Köşeden bir piksel (2 birim) eksilterek "piksel yuvarlaması" verir; dışarı taşan gölge olmaz. */
export const NOTCH = `polygon(0 ${UNIT}px, ${UNIT}px ${UNIT}px, ${UNIT}px 0, calc(100% - ${UNIT}px) 0, calc(100% - ${UNIT}px) ${UNIT}px, 100% ${UNIT}px, 100% calc(100% - ${UNIT}px), calc(100% - ${UNIT}px) calc(100% - ${UNIT}px), calc(100% - ${UNIT}px) 100%, ${UNIT}px 100%, ${UNIT}px calc(100% - ${UNIT}px), 0 calc(100% - ${UNIT}px))`;

/** Camın üst kenarındaki ince ışık */
const LIGHT = 'inset 0px 1px 0px rgba(255,255,255,0.45)';
export const BLUR = 'blur(16px) saturate(160%)';

/** Cam tonları. Gündüz zemin aydınlık, gece derindir; yazı karşıtlığı tests/atmosphere.test.mjs ile güvencede. */
export const GLASS = {
  day: {
    alpha: 0.2,
    text: '#062433',
    textDim: '#17404F',
    textFaint: '#3C6474',
    primary: '#08706D',
    bg: '#CFE9F5',
    sheet: 'rgba(236,247,252,0.72)',
    well: 'rgba(255,255,255,0.30)',
    surface2: 'rgba(255,255,255,0.34)',
    border: 'rgba(255,255,255,0.58)',
    backdrop: 'rgba(8,38,60,0.28)',
    accentText: '#A33C00',
    course: '#6B4500',
    danger: '#A81E28',
    cat: { todo: '#066360', project: '#5436B8', shopping: '#1B55BE', call: '#A82A51' },
    prio: { low: '#3C6474', medium: '#7D4A00', high: '#A81E28' },
  },
  night: {
    alpha: 0.09,
    text: '#F4F9FF',
    textDim: '#C3D3E4',
    textFaint: '#8298B0',
    primary: '#2DD4BF',
    bg: '#0B1626',
    sheet: 'rgba(10,18,34,0.66)',
    well: 'rgba(255,255,255,0.07)',
    surface2: 'rgba(255,255,255,0.13)',
    border: 'rgba(255,255,255,0.28)',
    backdrop: 'rgba(2,6,14,0.5)',
    accentText: '#FFA364',
    course: '#F5D27A',
    danger: '#FF8A8D',
    cat: { todo: '#4FE3D2', project: '#C9B6FF', shopping: '#9CC0FF', call: '#FFADC6' },
    prio: { low: '#9FB4C8', medium: '#FFC766', high: '#FF8A8D' },
  },
} as const;

export interface Skin {
  look: Look;
  r: Radii;
  /** Elle verilen köşe yarıçapı (daire düğme, nokta…) */
  round: (radius: number) => number;
  /** Kenar kalınlığı */
  edge: (width: number) => number;
  /** Basamaklı derinlik; piksel dışı görünümde gölge yok */
  step: (px: number) => { boxShadow?: string };
  /** Kart ve panel: çentikli köşe, üstte ışık, altta gölge */
  panel: () => Surface;
  /** Açılır panel gövdesi: camda tek bulanıklık katmanı burada */
  sheet: () => Surface;
  /** Yazı alanı ve oluk: içe çökük */
  sunken: () => Surface;
  /** Ana düğme: kabartma; `deep` alt basamağın rengi */
  raised: (deep: string) => Surface;
  type: Record<TypeName, TypeStyle>;
  /** Panel üst kenar ışığı ve alt gölgesi */
  lit: string;
  shade: string;
  drop: string;
}

const SOFT: Radii = { sm: 8, md: 12, lg: 18, xl: 24, pill: 999 };
const ROUND: Radii = { sm: 14, md: 20, lg: 28, xl: 34, pill: 999 };
const SHARP: Radii = { sm: 0, md: 0, lg: 0, xl: 0, pill: 0 };

/** Eş aralıklı, keskin; hepsi Türkçe harfleri taşıyan sistem yazıları (indirme yok). */
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, "Roboto Mono", "DejaVu Sans Mono", monospace';

/** `mono`: yerel (iOS/Android) tarafta tek aile adı gerekir; web'de sıralı liste. */
function typeScale(look: Look, mono: string): Record<TypeName, TypeStyle> {
  const px = look === 'pixel';
  const face = px ? { fontFamily: mono } : {};
  return {
    display: { fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: px ? -1 : -0.5, ...face },
    title: { fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: px ? -0.5 : 0, ...face },
    heading: { fontSize: 16, lineHeight: 22, fontWeight: '800' },
    body: { fontSize: 15, lineHeight: 22, fontWeight: '500' },
    label: { fontSize: 13, lineHeight: 18, fontWeight: '700' },
    caption: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
    num: { fontSize: 14, lineHeight: 18, fontWeight: '800', ...face },
  };
}

/** Piksel görünümün mod başına tonları. Temel temayla aynı turkuaz ailesinden; ana renkle birlikte döner. */
export const PIXEL_TONES = {
  day: { border: '#7FC1B9', lit: '#F3FFFD', shade: '#CFE9E5', drop: '#9FD3CC' },
  night: { border: '#1F5F6E', lit: '#12404D', shade: '#041419', drop: '#010A0D' },
} as const;

export function makeSkin(look: Look, tones: { lit: string; shade: string; drop: string }, mono: string = MONO): Skin {
  const px = look === 'pixel';
  const glass = look === 'glass';
  return {
    look,
    r: px ? SHARP : glass ? ROUND : SOFT,
    round: (radius) => (px ? 0 : radius),
    edge: (width) => (px ? (width <= 2 ? UNIT : UNIT + 1) : glass ? (width <= 2 ? 1 : 2) : width),
    step: (n) => (px ? { boxShadow: `${n}px ${n}px 0px ${tones.drop}` } : glass ? { boxShadow: `${LIGHT}, 0px 8px 22px rgba(4,18,36,0.28)` } : {}),
    panel: () => (px ? { boxShadow: `inset 0px 2px 0px ${tones.lit}, inset 0px -2px 0px ${tones.shade}`, clipPath: NOTCH } : glass ? { boxShadow: LIGHT } : {}),
    sheet: () => (glass ? { boxShadow: `${LIGHT}, 0px -10px 40px rgba(4,18,36,0.22)`, backdropFilter: BLUR } : {}),
    sunken: () => (px ? { boxShadow: `inset 2px 2px 0px ${tones.shade}` } : glass ? { boxShadow: 'inset 0px 1px 3px rgba(4,18,36,0.22)' } : {}),
    raised: (deep) => (px ? { boxShadow: `inset 0px 2px 0px rgba(255,255,255,0.35), inset 0px -3px 0px ${deep}`, clipPath: NOTCH } : glass ? { boxShadow: `inset 0px 1px 0px rgba(255,255,255,0.55), 0px 6px 16px ${deep}40` } : {}),
    type: typeScale(look, mono),
    ...tones,
  };
}
