// Su barı: günlük içilen su (ml) ve hedefe göre doluluk. Kayıt ve hedef sınırları src/shared/settings.ts içinde
// (water:YYYY-MM-DD, her gün kendi kaydında; yeni gün sıfırdan başlar). Bağımlılıksız. Testler: tests/water-bar.test.mjs

/** +1 Bardak */
export const GLASS_ML = 250;
/** +Yarım Şişe */
export const HALF_BOTTLE_ML = 500;

/** Ekle ya da geri al: 0'ın altına inmez, günlük üst sınırı aşmaz */
export const addMl = (current: number, delta: number, max = 10_000) => Math.min(max, Math.max(0, Math.round((Number.isFinite(current) ? current : 0) + delta)));

/** Doluluk oranı 0…1 */
export const waterRatio = (ml: number, goal: number) => (goal > 0 ? Math.min(1, Math.max(0, ml / goal)) : 0);

/** "2,5 L" · "1,25 L" · "0 L" (Türkçe ondalık virgül) */
export function litres(ml: number): string {
  const v = (Math.max(0, ml) / 1000).toFixed(2).replace(/\.?0+$/, '');
  return `${v.replace('.', ',')} L`;
}

/** Barın altındaki kısa durum cümlesi */
export function waterStatus(ml: number, goal: number): string {
  if (ml >= goal) return 'Hedef tamam, harikasın!';
  if (ml === 0) return 'Güne bir bardakla başla.';
  return `Hedefe ${litres(goal - ml)} kaldı`;
}
