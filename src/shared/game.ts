// Oyun kuralları: deneyim (TP), seviye, kedinin yüzü ve zincir riski. Bağımlılıksız.
// Hiçbir şey ayrıca saklanmaz; hepsi zincir kayıtlarından hesaplanır. İşaret kaldırılınca puan da geri gelir,
// her cihaz aynı sonucu görür. Testler: tests/game.test.mjs

export const XP_PER_POINT = 10;
const BONUS: Record<string, number> = { full: 50, saved: 25 };

export interface XpDay {
  earnedPoints: number;
  status: string;
}

export const dayXp = (d: XpDay) => Math.max(0, d.earnedPoints) * XP_PER_POINT + (BONUS[d.status] ?? 0);

/** Kapanmış günler + bugünün canlı durumu. */
export function totalXp(days: Record<string, XpDay>, today: string, live: XpDay): number {
  let sum = dayXp(live);
  for (const [day, d] of Object.entries(days)) if (day < today) sum += dayXp(d);
  return sum;
}

/** Bu seviyeden sonrakine geçmek için gereken TP. */
export const xpForLevel = (level: number) => 100 + 40 * (level - 1);

export interface LevelInfo {
  level: number;
  /** Bu seviyede biriken */
  into: number;
  need: number;
  coins: number;
}

export function levelOf(xp: number): LevelInfo {
  let level = 1;
  let into = Math.max(0, Math.floor(xp));
  const coins = Math.floor(into / 10);
  while (into >= xpForLevel(level)) into -= xpForLevel(level++);
  return { level, into, need: xpForLevel(level), coins };
}

/** sad: akşam ve %0 · calm: %0–49 · happy: %50–99 · joy: %100 */
export type CatMood = 'sad' | 'calm' | 'happy' | 'joy';

const RISK_HOUR = 20;

/**
 * Gün henüz başlamadıysa kedi sakin bekler; güne utançla başlatmasın. Yalnızca akşam (zincir riski saati) hâlâ hiçbir
 * şey bitmemişse üzülür. Bugün hiç görev yoksa hiç üzülmez.
 */
export function catMood(progress: number, hasTasks: boolean, hour: number): CatMood {
  if (!hasTasks) return 'calm';
  if (progress <= 0) return hour >= RISK_HOUR ? 'sad' : 'calm';
  if (progress < 0.5) return 'calm';
  return progress < 1 ? 'happy' : 'joy';
}

/** Akşam oldu ve günün yarısı bile bitmediyse günlük zincir tehlikededir. */
export const chainAtRisk = (progress: number, hasTasks: boolean, hour: number) =>
  hasTasks && hour >= RISK_HOUR && progress < 0.5;

// ── Tam gün sandığı ─────────────────────────────────────────────────────────
// Halkası tam dolan her günün bir sandığı vardır. İçi güne göre sabittir (her cihazda aynı); yalnızca "açıldı" bilgisi saklanır.
export type ChestKind = 'wood' | 'silver' | 'gold';
export interface Chest {
  day: string;
  kind: ChestKind;
  coins: number;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

/** Halka ekonomisiyle birlikte sandıklar küçüldü (gelirin çoğu şanstan değil düzenden gelsin); eski günlerinki aynı. */
export const SMALL_CHESTS_FROM = '2026-12-03';

export function chestOf(day: string): Chest {
  const c = chestRoll(day);
  return day < SMALL_CHESTS_FROM ? c : { ...c, coins: Math.round(c.coins / 2) };
}

function chestRoll(day: string): Chest {
  const n = hash(`sandik:${day}`);
  const roll = n % 100;
  const extra = Math.floor(n / 100);
  if (roll < 5) return { day, kind: 'gold', coins: 50 + (extra % 31) };
  if (roll < 30) return { day, kind: 'silver', coins: 20 + (extra % 16) };
  return { day, kind: 'wood', coins: 8 + (extra % 8) };
}

/** Tam günlerin sandıkları, eskiden yeniye. */
export function chests(days: Record<string, XpDay>, today: string, live: XpDay): Chest[] {
  const full = Object.keys(days).filter((d) => d < today && days[d].status === 'full');
  if (live.status === 'full') full.push(today);
  return full.sort().map(chestOf);
}

/** Açılmış sandıkların Halkası. İşareti kaldırılıp eksik kalan günün sandığı sayılmaz. */
export const chestCoins = (list: Chest[], opened: ReadonlySet<string>) =>
  list.reduce((sum, c) => sum + (opened.has(c.day) ? c.coins : 0), 0);
