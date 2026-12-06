// Zincir göstergesi: zincir kırılmadıkça 🔗 halkaları çoğalır, renk ve parıltı güçlenir. İlk günlerde her gün yeni
// halka gelir, sonra seyrekleşir (1 · 2 · 3 · 5 · 7 · 14 · 30 gün). Zincir kırılınca sıfırdan başlar.
// Bağımlılıksız. Testler: tests/chain-meter.test.mjs

/** Bu günlerde zincire yeni bir halka eklenir */
export const LINK_DAYS = [1, 2, 3, 5, 7, 14, 30] as const;
export const MAX_LINKS = LINK_DAYS.length;

/** Güç basamağı: yok · yeni · ısınıyor · güçlü · altın */
export type ChainTier = 'none' | 'start' | 'warm' | 'hot' | 'gold';

export interface ChainMeter {
  /** Gün olarak zincir uzunluğu */
  days: number;
  /** Görünen halka sayısı (0…7) */
  links: number;
  tier: ChainTier;
  /** Bir sonraki halkanın geleceği gün (en uzun basamaktaysa null) */
  next: number | null;
}

export function chainMeter(streak: number): ChainMeter {
  const days = Math.max(0, Math.floor(Number.isFinite(streak) ? streak : 0));
  const links = LINK_DAYS.filter((d) => days >= d).length;
  const next = LINK_DAYS.find((d) => d > days) ?? null;
  const tier: ChainTier = days === 0 ? 'none' : days < 3 ? 'start' : days < 7 ? 'warm' : days < 30 ? 'hot' : 'gold';
  return { days, links, tier, next };
}

/** Ekran okuyucu ve ipucu cümlesi */
export function chainMeterLabel(m: ChainMeter): string {
  if (m.days === 0) return 'Zincir yeni başlıyor: bugünü tamamla, ilk halka gelsin.';
  const head = `${m.days} günlük zincir, ${m.links} halka.`;
  return m.next ? `${head} ${m.next - m.days} gün sonra yeni halka.` : `${head} Zincir en güçlü halinde.`;
}
