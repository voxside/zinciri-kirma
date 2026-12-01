// Tasarım grameri: köşe, kenar, gölge ve yazı ölçeği. İki "deri" vardır:
//   pixel   — keskin köşe, kalın kenar, bulanıklıksız basamaklı gölge, eş aralıklı başlık ve sayı
//   classic — uygulamanın önceki yumuşak görünümü
// Bileşenler sabit sayı yazmaz; temadan okur: t.r.md · t.round(14) · t.edge(1) · t.step(3) · t.type.title
// Bağımlılıksız. Testler: tests/skin.test.mjs

export type Look = 'pixel' | 'classic';

/** Piksel ızgarasının birimi: kenar ve gölge bunun katıdır. */
export const UNIT = 2;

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

export interface Skin {
  look: Look;
  r: Radii;
  /** Elle verilen köşe yarıçapı (daire düğme, nokta…) */
  round: (radius: number) => number;
  /** Kenar kalınlığı */
  edge: (width: number) => number;
  /** Basamaklı derinlik; piksel dışı görünümde gölge yok */
  step: (px: number) => { boxShadow?: string };
  /** Köşesi çentikli piksel çerçeve (Faz 2 yüzeyleri). Kenarlık yerine geçer. */
  frame: (color: string, px?: number) => { borderWidth: number; borderColor?: string; boxShadow?: string };
  type: Record<TypeName, TypeStyle>;
  /** Panel üst kenar ışığı ve alt gölgesi */
  lit: string;
  shade: string;
}

const SOFT: Radii = { sm: 8, md: 12, lg: 18, xl: 24, pill: 999 };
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
  day: { border: '#7FC1B9', lit: '#FFFFFF', shade: '#9FD3CC' },
  night: { border: '#1F5F6E', lit: '#1A4A58', shade: '#010A0D' },
} as const;

export function makeSkin(look: Look, tones: { lit: string; shade: string }, mono: string = MONO): Skin {
  const px = look === 'pixel';
  return {
    look,
    r: px ? SHARP : SOFT,
    round: (radius) => (px ? 0 : radius),
    edge: (width) => (px ? (width <= 2 ? UNIT : UNIT + 1) : width),
    step: (n) => (px ? { boxShadow: `${n}px ${n}px 0px ${tones.shade}` } : {}),
    frame: (color, n = UNIT) =>
      px
        ? { borderWidth: 0, boxShadow: `0px -${n}px 0px ${color}, 0px ${n}px 0px ${color}, -${n}px 0px 0px ${color}, ${n}px 0px 0px ${color}` }
        : { borderWidth: 1, borderColor: color },
    type: typeScale(look, mono),
    ...tones,
  };
}
