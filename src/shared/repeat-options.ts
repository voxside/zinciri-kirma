// "Yeni" penceresindeki tekrar seçenekleri: Her gün · Sadece hafta içi (Pzt–Cum) · Takvimden seç (+ Tek sefer).
// Kayıt biçimi değişmez (src/lib/repeat.ts): hafta içi, haftanın günleri kuralıdır (Pzt–Cum). Eski kurallardaki diğer
// seçimler (3 günde bir, ayın günleri…) düzenlenirken bozulmaz; ayrı bir seçili çip olarak görünür.
// Bağımlılıksız. Testler: tests/repeat-options.test.mjs

export type RepeatChoice = 'once' | 'daily' | 'weekdays' | 'dates' | 'other';
export type PickableChoice = Exclude<RepeatChoice, 'other'>;

/** Pazartesi–Cuma (0 = Pazar) */
export const WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5];

export const CHOICE_LABEL: Record<PickableChoice, string> = {
  once: 'Tek sefer',
  daily: 'Her gün',
  weekdays: 'Sadece hafta içi (Pzt–Cum)',
  dates: 'Takvimden seç',
};

interface Value {
  mode: string;
  week: number[];
  month: number[];
  dates: string[];
}

const sameDays = (a: readonly number[], b: readonly number[]) => a.length === b.length && b.every((d) => a.includes(d));

/** Kayıtlı tekrarın hangi seçeneğe denk geldiği */
export function choiceOf(v: Value): RepeatChoice {
  if (v.mode === 'once') return 'once';
  if (v.mode === '1') return 'daily';
  if (v.mode === 'week' && sameDays(v.week, WEEKDAYS)) return 'weekdays';
  if (v.mode === 'dates') return 'dates';
  return 'other';
}

/** Seçeneğe dokununca yeni değer (takvimden seçilen günler korunur) */
export function applyChoice<V extends Value>(v: V, c: PickableChoice): V {
  switch (c) {
    case 'once':
      return { ...v, mode: 'once' };
    case 'daily':
      return { ...v, mode: '1' };
    case 'weekdays':
      return { ...v, mode: 'week', week: [...WEEKDAYS] };
    case 'dates':
      return { ...v, mode: 'dates' };
  }
}

/** Sunulan seçenekler: Tek sefer yalnızca izin verilen listelerde */
export const choicesFor = (allowOnce: boolean): PickableChoice[] => (allowOnce ? ['once', 'daily', 'weekdays', 'dates'] : ['daily', 'weekdays', 'dates']);
