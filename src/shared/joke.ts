// Hızlı tamamlama şakası: iki görev ~2,5 sn içinde bitirilirse ana karakter tek seferlik bir balon gösterir.
// Bekleme süresi var; art arda spam olmaz. Bağımlılıksız. Testler: tests/joke.test.mjs

export const JOKE_TEXT = 'Umarım beni kandırmaya çalışmıyorsun, çünkü ben düşünceleri olmayan bir yapay zekâyım...';
/** İki tamamlama arasındaki en uzun süre (ms). */
export const JOKE_WINDOW_MS = 2500;
/** Bir gösterimden sonra yeniden çıkmadan önce beklenecek süre (ms). */
export const JOKE_COOLDOWN_MS = 10 * 60_000;

/**
 * Yeni tamamlama anında şaka çıkmalı mı?
 * `prev`: bir önceki tamamlamanın anı (yoksa null), `lastShown`: son gösterim (yoksa null).
 */
export function shouldJoke(now: number, prev: number | null, lastShown: number | null): boolean {
  if (prev === null || now - prev < 0 || now - prev > JOKE_WINDOW_MS) return false;
  return lastShown === null || now - lastShown >= JOKE_COOLDOWN_MS;
}
