// Market: katalog, karakter modeli, sahiplik ve cüzdan. Bağımlılıksız. Testler: tests/market.test.mjs
// Karakter ve yoldaşlar Halka kazancını artırır (src/shared/figures.ts); zinciri ve puanı hiçbir ürün değiştirmez.

export type Slot = 'character' | 'accessory' | 'companion' | 'frame' | 'confetti' | 'glow' | 'prestige';
export type Tier = 1 | 2 | 3;
export const TIER_LABEL: Record<Tier, string> = { 1: 'Günlük', 2: 'Nadir', 3: 'Efsane' };
export const SLOT_LABEL: Record<Slot, string> = { character: 'Karakter', accessory: 'Aksesuar', companion: 'Yoldaş', frame: 'Halka ışığı', confetti: 'Kutlama', glow: 'Parıltı', prestige: 'Prestij' };

export interface MarketItem {
  id: string;
  name: string;
  slot: Slot;
  tier: Tier;
  price: number;
  /** Kazanç çarpanı (karakter ve yoldaş) ve eşleştiği ilgi alanı */
  mult?: number;
  tag?: string;
  /** Satın almak için gereken koşul */
  need?: { streak?: number; owned?: number };
  /** Kullanıcının PNG'si olan karakter/yoldaş */
  art?: CharacterArt;
  /** Yalnızca alındığı gün geçerli, tekrar alınabilir */
  daily?: boolean;
  /** Sınırsız alınabilir; her biri öncekinden pahalıdır (katalog bitince de Halka'nın değeri kalsın) */
  series?: boolean;
}

export type Mood = 'sad' | 'calm' | 'happy' | 'joy';
/** Tek görsel ya da ruh hali başına görsel (eksikler `calm`e düşer). */
export type CharacterArt = { base: string } & Partial<Record<Mood, string>>;

/** public/characters/manifest.json içindeki bir kayıt */
export interface CharacterItem extends MarketItem {
  slot: 'character' | 'companion';
  art: CharacterArt;
}

export const CATALOG: readonly MarketItem[] = [
  { id: 'parilti', name: 'Günlük parıltı', slot: 'glow', tier: 1, price: 15, daily: true },
  { id: 'atki', name: 'Turuncu atkı', slot: 'accessory', tier: 1, price: 40 },
  { id: 'seker', name: 'Şeker konfeti', slot: 'confetti', tier: 1, price: 60 },
  { id: 'kivil', name: 'Kıvıl', slot: 'companion', tier: 1, price: 85, mult: 1.1, tag: 'tavsan' },
  { id: 'gece', name: 'Gece postu', slot: 'character', tier: 1, price: 120, mult: 1.15, tag: 'tilki' },
  { id: 'gozluk', name: 'Gözlük', slot: 'accessory', tier: 2, price: 165 },
  { id: 'pofuduk', name: 'Pofuduk', slot: 'companion', tier: 2, price: 220, mult: 1.25, tag: 'baykus' },
  { id: 'aurora', name: 'Kuzey ışığı', slot: 'frame', tier: 2, price: 290 },
  { id: 'yildiz', name: 'Yıldız yağmuru', slot: 'confetti', tier: 2, price: 375 },
  { id: 'kar', name: 'Kar postu', slot: 'character', tier: 2, price: 480, mult: 1.5, tag: 'kaplumbaga' },
  { id: 'kozmik', name: 'Kozmik ışık', slot: 'frame', tier: 3, price: 620 },
  { id: 'aycik', name: 'Aycık', slot: 'companion', tier: 3, price: 790, need: { streak: 7 }, mult: 1.75, tag: 'kus' },
  { id: 'tac', name: 'Şapka', slot: 'accessory', tier: 3, price: 1000, need: { streak: 14 } },
  { id: 'altin', name: 'Altın post', slot: 'character', tier: 3, price: 1300, need: { owned: 10 }, mult: 2, tag: 'kunduz' },
  { id: 'prestij', name: 'Prestij yıldızı', slot: 'prestige', tier: 3, price: 400, need: { owned: 8 }, series: true },
];

// "f-" ile başlayan kimlikler ücretsiz başlangıç figürlerine ayrılmıştır.
const ID_RE = /^(?!f-)[a-z0-9][a-z0-9-]{0,39}$/;
const FILE_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}\.(png|webp)$/;
export const CHARACTER_DIR = '/characters/';
const MOODS: Mood[] = ['sad', 'calm', 'happy', 'joy'];
export const TAGS = ['kunduz', 'kus', 'tilki', 'tavsan', 'baykus', 'kurbaga', 'penguen', 'kaplumbaga'];
/** Çarpan yazılmamışsa fiyat katmanından. */
const defaultMult = (tier: Tier) => ({ 1: 1.1, 2: 1.25, 3: 1.5 })[tier];
/** Fiyat yazılmamışsa: sıradaki karakterler giderek pahalılaşır. */
export const defaultPrice = (i: number) => Math.round((100 * 1.45 ** Math.min(i, 8)) / 5) * 5;

/** Kullanıcının karakter listesi. Bozuk kayıt atlanır, uygulama çalışmaya devam eder. */
export function parseManifest(raw: unknown): CharacterItem[] {
  const list = (raw as { characters?: unknown } | null)?.characters;
  if (!Array.isArray(list)) return [];
  const taken = new Set(CATALOG.map((x) => x.id));
  const out: CharacterItem[] = [];
  for (const x of list.slice(0, 200) as Record<string, unknown>[]) {
    if (!x || typeof x !== 'object') continue;
    const { id, name, image, price, tier, kind, moods, need, multiplier, interest } = x;
    if (typeof id !== 'string' || !ID_RE.test(id) || taken.has(id)) continue;
    if (typeof name !== 'string' || !name.trim() || typeof image !== 'string' || !FILE_RE.test(image)) continue;
    const cost = typeof price === 'number' && Number.isInteger(price) && price >= 10 && price <= 5000 ? price : defaultPrice(out.length);
    const art: CharacterArt = { base: CHARACTER_DIR + image };
    for (const m of MOODS) {
      const f = (moods as Record<string, unknown> | undefined)?.[m];
      if (typeof f === 'string' && FILE_RE.test(f)) art[m] = CHARACTER_DIR + f;
    }
    const level: Tier = tier === 1 || tier === 2 || tier === 3 ? tier : cost < 150 ? 1 : cost < 550 ? 2 : 3;
    const streak = (need as { streak?: unknown } | undefined)?.streak;
    taken.add(id);
    out.push({
      id,
      name: name.trim().slice(0, 24),
      slot: kind === 'companion' ? 'companion' : 'character',
      tier: level,
      price: cost,
      mult: typeof multiplier === 'number' && multiplier >= 1 && multiplier <= 2 ? Math.round(multiplier * 100) / 100 : defaultMult(level),
      ...(typeof interest === 'string' && TAGS.includes(interest) ? { tag: interest } : {}),
      art,
      ...(typeof streak === 'number' && streak > 0 && streak <= 365 ? { need: { streak: Math.floor(streak) } } : {}),
    });
  }
  return out;
}

// ── Sahiplik ────────────────────────────────────────────────────────────────
/** id → ödenen Halka (0 = geri alındı). Günlük ürünlerde anahtar "id@YYYY-MM-DD". */
export type Purchases = Record<string, number>;
export const dailyId = (id: string, day: string) => `${id}@${day}`;

export const seriesCount = (p: Purchases, id: string) => {
  let n = 0;
  while ((p[`${id}@${n + 1}`] ?? 0) > 0) n++;
  return n;
};
/** Satın almanın kayıt anahtarı (kayıp eki hariç) ve o anki fiyatı; `p` envanterdir. */
export const buyKey = (item: MarketItem, p: Purchases, today: string) =>
  item.series ? `${item.id}@${seriesCount(p, item.id) + 1}` : item.daily ? dailyId(item.id, today) : item.id;
export const priceOf = (item: MarketItem, p: Purchases) => (item.series ? item.price * (seriesCount(p, item.id) + 1) : item.price);

export const spentOf = (p: Purchases) => Object.values(p).reduce((a, b) => a + Math.max(0, b), 0);
/** İki cihaz çevrimdışıyken aynı Halka'yı harcadıysa bakiye eksiye düşmez, sıfırda bekler. */
export const balanceOf = (minted: number, p: Purchases, repairs = 0) => Math.max(0, minted - spentOf(p) - repairs);
export const owns = (p: Purchases, item: MarketItem, today: string) => !item.series && (p[item.daily ? dailyId(item.id, today) : item.id] ?? 0) > 0;
export const ownedCount = (p: Purchases, items: readonly MarketItem[]) => items.filter((x) => !x.daily && !x.series && (p[x.id] ?? 0) > 0).length;

export type Offer = 'owned' | 'locked' | 'ready' | 'near' | 'far';
/** near: bakiye fiyatın %80'ine ulaştı (hedefe yakınlık) */
export function offerOf(item: MarketItem, balance: number, p: Purchases, today: string, bestStreak: number, count: number): Offer {
  if (owns(p, item, today)) return 'owned';
  if ((item.need?.streak ?? 0) > bestStreak || (item.need?.owned ?? 0) > count) return 'locked';
  const price = priceOf(item, p);
  if (balance >= price) return 'ready';
  return balance >= price * 0.8 ? 'near' : 'far';
}

/** Takılı ürünler: yalnızca sahip olunan ve bilinen ürün geçerli sayılır. */
export function loadoutOf(equipped: Record<string, string>, p: Purchases, items: readonly MarketItem[], today: string): Partial<Record<Slot, MarketItem>> {
  const out: Partial<Record<Slot, MarketItem>> = {};
  for (const item of items) if (owns(p, item, today) && (item.daily || equipped[item.slot] === item.id)) out[item.slot] = item;
  return out;
}
