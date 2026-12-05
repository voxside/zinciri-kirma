// Seri, uygulamadakiyle aynı kuralla (src/hooks/use-day.ts): son sıfırlama noktasından (kırık gün ya da Zaman Testi
// işareti) önceki günler seriye girmez. Önceden Koç ve MCP test işaretini bilmediği için uygulamadan uzun seri söyleyebiliyordu.
// "_" ile başlayan dosya uç nokta değildir.

import { computeStreak } from '../src/shared/day-plan.js';
import { counts, lossEvents, nextDay, resetPoints } from '../src/shared/loss.js';
import { parseSettings, resetMarks } from '../src/shared/settings.js';

export interface ChainRow {
  day: string;
  status: string;
  earned_points?: number | null;
  target_points?: number | null;
}

/**
 * rows: kapanmış günler (chain_days) · statusOf: seride okunacak durum (kapanmamış günler için tahmin de olabilir)
 * settings: profiles.settings (test işaretleri buradan). Günün bitişi UTC ile yaklaşık alınır; yalnızca aynı güne
 * düşen kırılma ve işaretin sırasını etkiler, ikisinde de o gün ve öncesi seriden çıkar.
 */
export function chainStreak(rows: readonly ChainRow[], statusOf: (day: string) => string | undefined, today: string, todayStatus: string, settings: unknown): number {
  const days = Object.fromEntries(rows.map((r) => [r.day, { status: r.status, targetPoints: r.target_points ?? 0, earnedPoints: r.earned_points ?? undefined }]));
  const cut = resetPoints(lossEvents(days, today), resetMarks(parseSettings(settings)), (d) => Date.parse(`${nextDay(d)}T00:00:00Z`)).at(-1);
  return computeStreak((d) => (counts(d, cut) ? statusOf(d) : undefined), today, todayStatus);
}
