// Oyun kuralları: deneyim (TP), seviye, sikke, kedinin yüzü ve zincir riski. Bağımlılıksız.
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

/** sad: %0 · calm: %1–49 · happy: %50–99 · joy: %100 */
export type CatMood = 'sad' | 'calm' | 'happy' | 'joy';

/** Bugün hiç görev yoksa kedi üzülmez, sakin bekler. */
export function catMood(progress: number, hasTasks: boolean): CatMood {
  if (!hasTasks) return 'calm';
  if (progress <= 0) return 'sad';
  if (progress < 0.5) return 'calm';
  return progress < 1 ? 'happy' : 'joy';
}

const RISK_HOUR = 20;

/** Akşam oldu ve günün yarısı bile bitmediyse günlük zincir tehlikededir. */
export const chainAtRisk = (progress: number, hasTasks: boolean, hour: number) =>
  hasTasks && hour >= RISK_HOUR && progress < 0.5;
