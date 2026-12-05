// Kare hızı kararı (bağımlılıksız). Testler: tests/perf.test.mjs

/**
 * Ekran kareleri arasındaki süreler (ms) "akıcı değil" diyor mu? Ortanca 50 ms üstü (saniyede 20 karenin altı) ya da
 * aralıkların %15'i 100 ms'yi aşıyorsa yavaş. iPhone Düşük Güç modundaki sabit 30 kare/sn yavaş sayılmaz.
 */
export function isSlow(gaps: readonly number[]): boolean {
  if (gaps.length < 20) return false;
  const sorted = [...gaps].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const long = gaps.filter((g) => g > 100).length / gaps.length;
  return median > 50 || long >= 0.15;
}
