// Gün planı kuralları — uygulama (src/) ve sunucu (api/) AYNI hesabı kullansın diye tek yerde.
// Bilinçli olarak bağımlılıksız: React Native, saat deposu veya takma adlı (@/) içe aktarma yok.
// Testler: tests/day-plan.test.mjs  (npm test)

// ── Tarih (YYYY-MM-DD anahtarları; saat diliminden bağımsız) ───────────────
const toUtc = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

export function addDays(day: string, n: number): string {
  return new Date(toUtc(day) + n * 86_400_000).toISOString().slice(0, 10);
}

/** a'dan b'ye kaç gün (b − a). */
export function diffDays(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

// ── Puan ve gün ilerlemesi ─────────────────────────────────────────────────
type Level = 'low' | 'medium' | 'high';

export interface PlanTask {
  category: string;
  status: string;
  priority: Level;
  energyRequired: Level;
  planDate: string | null;
  isMinimum: boolean;
  ruleId?: string | null;
  sourceRef?: string | null;
}

export interface PlanRule {
  id: string;
  intervalDays: number;
  anchorDate: string;
  active: boolean;
}

const PRIORITY_POINTS: Record<Level, number> = { low: 1, medium: 2, high: 3 };
const ENERGY_BONUS: Record<Level, number> = { low: 0, medium: 1, high: 2 };

/** Görevin halkaya katkısı: öncelik + (rutinlerde) enerji bonusu. */
export function taskPoints(t: Pick<PlanTask, 'category' | 'priority' | 'energyRequired'>): number {
  return PRIORITY_POINTS[t.priority] + (t.category === 'todo' ? ENERGY_BONUS[t.energyRequired] : 0);
}

export type DayStatus = 'in_progress' | 'full' | 'saved' | 'broken' | 'frozen';

export interface DayProgress {
  targetPoints: number;
  earnedPoints: number;
  /** Tüm görevlere göre 0..1 */
  progress: number;
  /** Halkada gösterilen dolum. Zor gün modunda kritik görevlere göre hesaplanır. */
  displayProgress: number;
  minimumTotal: number;
  minimumDone: number;
  isFull: boolean;
  isSaved: boolean;
  status: DayStatus;
}

export function computeDay(tasksForDay: PlanTask[], mvdMode: boolean): DayProgress {
  let target = 0;
  let earned = 0;
  let minTarget = 0;
  let minEarned = 0;
  let minimumTotal = 0;
  let minimumDone = 0;

  for (const t of tasksForDay) {
    if (t.status === 'skipped') continue;
    const p = taskPoints(t);
    const done = t.status === 'done';
    target += p;
    if (done) earned += p;
    if (t.isMinimum) {
      minimumTotal++;
      minTarget += p;
      if (done) {
        minimumDone++;
        minEarned += p;
      }
    }
  }

  const progress = target > 0 ? Math.min(1, earned / target) : 0;
  const isFull = target > 0 && earned >= target;
  const isSaved = !isFull && mvdMode && minimumTotal > 0 && minimumDone === minimumTotal;
  const displayProgress =
    mvdMode && minimumTotal > 0 && !isFull ? Math.min(1, minEarned / minTarget) : progress;

  return {
    targetPoints: target,
    earnedPoints: earned,
    progress,
    displayProgress,
    minimumTotal,
    minimumDone,
    isFull,
    isSaved,
    status: isFull ? 'full' : isSaved ? 'saved' : 'in_progress',
  };
}

/** Gün kapanırken kesin durum: tam / kurtarıldı / kırık. */
export function closingStatus(p: DayProgress): DayStatus {
  if (p.isFull) return 'full';
  if (p.isSaved) return 'saved';
  return 'broken';
}

export const isLinkIntact = (s: string | undefined) => s === 'full' || s === 'saved' || s === 'frozen';

/** Kesintisiz seri: dünden geriye sağlam halkalar (+ bugün sağlamsa bugün). Eksik gün seriyi bitirir. */
export function computeStreak(
  statusOf: (day: string) => string | undefined,
  today: string,
  todayStatus: string,
): number {
  let n = isLinkIntact(todayStatus) ? 1 : 0;
  for (let k = addDays(today, -1); isLinkIntact(statusOf(k)); k = addDays(k, -1)) n++;
  return n;
}

// ── Sabit kurallar ve devir ────────────────────────────────────────────────
/** Kuralın bugüne kadarki en son vade günü; henüz başlamadıysa null. */
export function lastDueDay(r: PlanRule, today: string): string | null {
  const d = diffDays(r.anchorDate, today);
  return d < 0 ? null : addDays(r.anchorDate, d - (d % r.intervalDays));
}

/**
 * Bugün kopyası üretilmesi gereken kurallar ve kopyanın vade günü.
 * Seyrek kurallarda (3/7/14 gün) vade günü uygulama açılmadıysa vade kaybolmaz; ilk açılışta üretilir.
 * Bekleyen bir kopya varsa yenisi açılmaz.
 */
export function missingRuleInstances<R extends PlanRule>(
  tasks: Pick<PlanTask, 'ruleId' | 'planDate' | 'status'>[],
  rules: R[],
  today: string,
): { rule: R; dueDay: string }[] {
  const out: { rule: R; dueDay: string }[] = [];
  for (const rule of rules) {
    if (!rule.active) continue;
    const dueDay = lastDueDay(rule, today);
    if (!dueDay) continue;
    const covered = tasks.some(
      (t) =>
        t.ruleId === rule.id &&
        ((t.planDate !== null && t.planDate >= dueDay) || (rule.intervalDays > 1 && t.status === 'pending')),
    );
    if (!covered) out.push({ rule, dueDay });
  }
  return out;
}

/** Geçmişte kalmış bekleyen görev bugüne ne olur? */
export function carryAction(
  t: Pick<PlanTask, 'status' | 'planDate' | 'ruleId' | 'sourceRef'>,
  ruleById: (id: string) => PlanRule | undefined,
  today: string,
): 'keep' | 'carry' | 'skip' {
  if (t.status !== 'pending' || t.planDate === null || t.planDate >= today) return 'keep';
  // Ders kopyası devretmez: geçmişte bekleyen kopya kaçırılmış ders demektir (bkz. schedule.ts).
  if (t.sourceRef?.startsWith('class:')) return 'keep';
  const rule = t.ruleId ? ruleById(t.ruleId) : undefined;
  // Günlük sabit görev devretmez; yerine bugünün yenisi gelir. Diğerleri bugüne devreder.
  return rule && rule.intervalDays === 1 ? 'skip' : 'carry';
}

/**
 * Uygulama bugün hiç açılmamış olsa bile bugünün planı (sunucu için salt okuma):
 * bugüne planlı + devreden görevler, artı henüz oluşmamış sabit görev kopyaları.
 */
export function projectToday<T extends PlanTask, R extends PlanRule>(tasks: T[], rules: R[], today: string) {
  const byId = new Map(rules.map((r) => [r.id, r]));
  return {
    planned: tasks.filter((t) => t.planDate === today && t.status !== 'skipped'),
    carried: tasks.filter((t) => carryAction(t, (id) => byId.get(id), today) === 'carry'),
    upcomingRules: missingRuleInstances(tasks, rules, today),
  };
}
