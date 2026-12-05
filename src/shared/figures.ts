// Figürler: ücretsiz başlangıç kadrosu, kazanç çarpanı, ilgi alanı sinerjisi ve zincir onarım bedeli.
// Bağımlılıksız. Testler: tests/figures.test.mjs
//
// - Çarpan yalnızca görev kazancına işler (gün bonusu, kıvılcım ve sandık büyümez).
// - Karakter ve yoldaşın çarpanları toplanmaz; büyük olan geçer. Zincir × figür en çok 3x olur.
// - Eşleşen ilgi alanında +0,25x, görev başına bir kez (kaç figür eşleşirse eşleşsin).
// - Hangi günde hangi figür takılıydı, "fig:<gün>" kaydında durur; figür değişince geçmiş kazanç değişmez.

export const SYNERGY = 0.25;
export const COMBO_MAX = 3;
/** İlgi alanı çalışması: her 15 dakika 1 Halka, günde en çok 4 */
export const STUDY_STEP = 15;
export const STUDY_MAX = 4;

/** İlgi alanı etiketi → okunur ad (etiketler pet türleriyle aynıdır; metinden eşleme: src/shared/pets.ts) */
export const TAG_LABEL: Record<string, string> = {
  kunduz: 'Tasarım',
  kus: 'Müzik',
  tilki: 'Yazılım',
  tavsan: 'Spor',
  baykus: 'Okuma ve ders',
  kurbaga: 'Dil',
  penguen: 'Mutfak',
  kaplumbaga: 'Doğa',
};

export type CatId = 'kor' | 'koz';
export const MAIN_CATS: readonly { id: CatId; name: string; sex: 'erkek' | 'kiz'; label: string }[] = [
  { id: 'kor', name: 'Kor', sex: 'erkek', label: 'Erkek su perisi' },
  { id: 'koz', name: 'Köz', sex: 'kiz', label: 'Kız su perisi' },
];
export const catOf = (id: unknown): CatId => (id === 'koz' ? 'koz' : 'kor');

export interface BaseFigure {
  id: string;
  name: string;
  /** Hem çizimin türü hem ilgi alanı etiketi */
  tag: string;
}
export const BASE_FIGURES: readonly BaseFigure[] = [
  { id: 'f-boncuk', name: 'Boncuk', tag: 'kunduz' },
  { id: 'f-nota', name: 'Nota', tag: 'kus' },
  { id: 'f-piksel', name: 'Piksel', tag: 'tilki' },
  { id: 'f-zipir', name: 'Zıpır', tag: 'tavsan' },
  { id: 'f-bilge', name: 'Bilge', tag: 'baykus' },
];
export const isBaseFigure = (id: string) => BASE_FIGURES.some((f) => f.id === id);

/** Bir günün figürleri */
export interface Figures {
  character: string;
  companion: string;
  placed: string[];
}
export const NO_FIGURES: Figures = { character: '', companion: '', placed: [] };
export const figuresText = (f: Figures) => [f.character, f.companion, [...f.placed].sort().join('.')].join('|');
export function parseFigures(text: string): Figures {
  const [character = '', companion = '', placed = ''] = text.split('|');
  return { character, companion, placed: placed ? placed.split('.').filter(isBaseFigure) : [] };
}

/** O gün geçerli figürler: en son kayıt; ama son kayıptan önceki kayıt geçmez (figürler düştü). */
export function figuresOn(records: Record<string, string>, day: string, losses: readonly string[]): Figures {
  let loss = '';
  for (const l of losses) if (l < day && l > loss) loss = l;
  let best = '';
  for (const d of Object.keys(records)) if (d <= day && d > loss && d > best) best = d;
  return best ? parseFigures(records[best]) : NO_FIGURES;
}

export interface FigureInfo {
  id: string;
  mult?: number;
  tag?: string;
}

/** Figürlerin taban çarpanı ve eşleştiği etiketler. */
export function boostOf(f: Figures, items: readonly FigureInfo[]): { mult: number; tags: Set<string> } {
  const worn = [f.character, f.companion].map((id) => items.find((x) => x.id === id)).filter((x) => x !== undefined);
  const tags = new Set<string>();
  for (const x of worn) if (x.tag) tags.add(x.tag);
  for (const id of f.placed) {
    const b = BASE_FIGURES.find((x) => x.id === id);
    if (b) tags.add(b.tag);
  }
  return { mult: Math.max(1, ...worn.map((x) => x.mult ?? 1)), tags };
}

/** Görevlerin ortalama çarpanı: eşleşenlerin payı kadar sinerji eklenir. */
export function taskBoost(b: { mult: number; tags: ReadonlySet<string> }, tags: readonly (string | null)[]): number {
  if (!tags.length) return b.mult;
  return b.mult + (SYNERGY * tags.filter((t) => t !== null && b.tags.has(t)).length) / tags.length;
}

/** Günün çalışma kazancı (çarpansız birim) ve eşleşme çarpanı. */
export function studyOf(b: { mult: number; tags: ReadonlySet<string> }, sessions: readonly { minutes: number; tag: string | null }[]): { units: number; boost: number } {
  const total = sessions.reduce((s, x) => s + x.minutes, 0);
  const match = sessions.reduce((s, x) => s + (x.tag !== null && b.tags.has(x.tag) ? x.minutes : 0), 0);
  return { units: Math.min(STUDY_MAX, Math.floor(total / STUDY_STEP)), boost: b.mult + (total ? (SYNERGY * match) / total : 0) };
}

// ── Zincir onarımı ──────────────────────────────────────────────────────────
export const REPAIR_BASE = 20;
export const REPAIR_MIN = 10;
const DAY = 86_400_000;

/**
 * Onarım bedeli. Kırılınca bakiye de sıfırlandığı için yeniden kazanılarak ödenir: ilk gün 20, sonra her gün dörtte bir
 * düşer, 10'un altına inmez; birkaç görev yeter, kimse kilitli kalmaz.
 */
export function repairCost(loss: string, today: string): number {
  const age = Math.max(1, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${loss}T00:00:00Z`)) / DAY));
  return Math.max(REPAIR_MIN, Math.round(REPAIR_BASE * Math.max(0, 1 - 0.25 * (age - 1))));
}

export type ChainState = 'saglam' | 'kirik' | 'onarildi';
export const chainState = (loss: string | undefined, repaired: readonly string[]): ChainState => (!loss ? 'saglam' : repaired.includes(loss) ? 'onarildi' : 'kirik');
