// Sonsuz saat tekerleğinin hesabı: değerler art arda 5 kez dizilir, tekerlek ortadaki kopyadan başlar. Durduğunda
// orta kopyanın dışındaysa aynı değerin orta kopyadaki yerine animasyonsuz geçer: görüntü aynı kalır, uç hiç gelmez.
// Böylece 22 → 23 → 00 → 01 ve tersi kesintisiz döner. Bağımlılıksız. Testler: tests/wheel-loop.test.mjs

/** Değer listesinin kaç kopyası dizilir (tek sayı: tam ortada bir kopya olsun) */
export const LOOP_COPIES = 5;
const MID = Math.floor(LOOP_COPIES / 2);

/** Sıra numarasını 0…n-1 aralığına sarar (eksi sayılar dahil) */
export const wrapIndex = (i: number, n: number) => ((i % n) + n) % n;

/** Değerin orta kopyadaki sırası: tekerlek buradan başlar */
export const loopStart = (n: number, valueIndex: number) => n * MID + wrapIndex(valueIndex, n);

/** Durulan yer orta kopyanın dışında mı? */
export const needsRecenter = (i: number, n: number) => Math.floor(i / n) !== MID;

/** Aynı değerin orta kopyadaki yeri */
export const recenter = (i: number, n: number) => loopStart(n, wrapIndex(i, n));

/** Dizilen toplam satır */
export const loopLength = (n: number) => n * LOOP_COPIES;

/** Bir adım ileri/geri, uçta başa sarar (23 → 00, 00 → 23) */
export function stepValue<T>(values: readonly T[], value: T, dir: 1 | -1): T {
  const i = values.indexOf(value);
  return values[wrapIndex((i < 0 ? 0 : i) + dir, values.length)];
}

/** Saat ve dakika sütunlarının değerleri; dakika adımı 5 (görevler) ya da 1 (zaman paneli) */
export const HOUR_VALUES = Array.from({ length: 24 }, (_, i) => i);
export const minuteValues = (step: 1 | 5) => Array.from({ length: 60 / step }, (_, i) => i * step);
