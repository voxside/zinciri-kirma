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

/** Özel günler. Haftanın günleri 0 = Pazar … 6; ayın günleri 1…31 (kısa ayda ayın son gününe düşer). */
export type RuleSchedule =
  | { kind: 'week'; days: number[] }
  | { kind: 'month'; days: number[] }
  | { kind: 'dates'; dates: string[] };

export interface PlanRule {
  id: string;
  intervalDays: number;
  anchorDate: string;
  active: boolean;
  /** Varsa intervalDays yerine geçer. */
  schedule?: RuleSchedule | null;
}

/**
 * Eski sürümlerin ilk açılışta koyduğu örnek görevlerin işareti (sourceRef). Artık örnek konmuyor: dokunulmamış (bekleyen)
 * örnekler cihazda (persist v6 göçü) ve bulutta (senkron) silinir. Bekleyen örnek zincire de sayılmaz. Tamamlanan örnek
 * sıradan görev gibi kalır; kullanıcı düzenlerse işaret düşer.
 */
export const EXAMPLE_REF = 'example';

export interface SampleLike {
  status: string;
  sourceRef?: string | null;
  ruleId?: string | null;
  title?: string;
  category?: string;
  source?: string;
  estMinutes?: number | null;
  quantity?: string | null;
  createdAt?: string;
}

/**
 * İşaretten (EXAMPLE_REF) ÖNCEKİ sürümlerin örnekleri işaretsizdir: her cihaz/kurulum bir kopya ekleyip hesaba gönderdi,
 * hesapta aynı örnekten 3'er tane birikti. Onları birebir parmak iziyle tanırız (başlık + tür + süre/miktar + bu tarihten
 * önce oluşturulmuş). Kullanıcının bugün sonrası kendi eklediği "Süt" gibi görevler bu yüzden etkilenmez.
 */
export const LEGACY_SAMPLE_BEFORE = '2026-12-06T00:00:00Z';
const LEGACY_SAMPLES: Record<string, (t: SampleLike) => boolean> = {
  'Günün en önemli işine 25 dk odaklan': (t) => t.category === 'todo' && t.estMinutes === 25,
  '10 dakika yürüyüş': (t) => t.category === 'todo' && t.estMinutes === 10,
  Süt: (t) => t.category === 'shopping' && t.quantity === '1 lt',
};
export function isLegacySample(t: SampleLike): boolean {
  if (t.status === 'done' || t.sourceRef || t.ruleId || (t.source ?? 'manual') !== 'manual') return false;
  if (t.createdAt && !(Date.parse(t.createdAt) < Date.parse(LEGACY_SAMPLE_BEFORE))) return false;
  const match = t.title ? LEGACY_SAMPLES[t.title] : undefined;
  return !!match && match(t);
}

/** Dokunulmamış örnek: yeni (işaretli) ya da eski (işaretsiz, parmak izli). Cihazda ve bulutta silinir. */
export const isPendingExample = (t: SampleLike) => (t.sourceRef === EXAMPLE_REF && t.status !== 'done') || isLegacySample(t);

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
    if (t.status === 'skipped' || isPendingExample(t)) continue;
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

/**
 * Zincirin çizildiği ilk gün: cihazın başlangıç günü (ilk görevli gün) ya da daha eski kapanmış bir gün. Hesaptan ya da
 * öteki cihazdan gelen eski halkalar bu cihaz sonradan başladı diye gizlenmez.
 */
export function chainStart(firstDay: string, chainDays: Record<string, unknown>): string {
  let start = firstDay;
  for (const day of Object.keys(chainDays)) if (day < start) start = day;
  return start;
}

export const isLinkIntact = (s: string | undefined) => s === 'full' || s === 'saved' || s === 'frozen';

// ── Esneme günü ─────────────────────────────────────────────────────────────
/** Bu günden önce kapanmış kırık günler değişmez (kural geriye işlemez). */
export const FLEX_FROM = '2026-12-05';

/** Günün haftasının pazartesisi (hafta Pazartesi–Pazar). */
export function weekStart(day: string): string {
  return addDays(day, -((new Date(toUtc(day)).getUTCDay() + 6) % 7));
}

/**
 * Haftada bir esneme günü: görevi olduğu hâlde tamamlanmayan gün, o hafta (Pazartesi–Pazar) esneme günü henüz
 * kullanılmadıysa kırık yerine "frozen" kapanır; zincir kopmaz, sıfırlama olmaz. Görevi olmayan gün etkilenmez.
 * statusOf: haftanın öteki günlerinin kapanış durumu.
 */
export function flexStatus(status: DayStatus, targetPoints: number, day: string, statusOf: (day: string) => string | undefined): DayStatus {
  if (status !== 'broken' || targetPoints <= 0 || day < FLEX_FROM) return status;
  const monday = weekStart(day);
  for (let i = 0; i < 7; i++) {
    const d = addDays(monday, i);
    if (d !== day && statusOf(d) === 'frozen') return status;
  }
  return 'frozen';
}

/** Kesintisiz seri: dünden geriye sağlam halkalar (+ bugün sağlamsa bugün). Eksik gün seriyi bitirir; esneme günü bitirmez ama saymaz. */
export function computeStreak(
  statusOf: (day: string) => string | undefined,
  today: string,
  todayStatus: string,
): number {
  let n = isLinkIntact(todayStatus) && todayStatus !== 'frozen' ? 1 : 0;
  for (let k = addDays(today, -1); isLinkIntact(statusOf(k)); k = addDays(k, -1)) if (statusOf(k) !== 'frozen') n++;
  return n;
}

// ── Sabit kurallar ve devir ────────────────────────────────────────────────
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Buluttan/diskten gelen gün seçimini doğrular; bozuksa yok sayar (kural aralığına döner). */
export function parseRuleSchedule(raw: unknown): RuleSchedule | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as { kind?: unknown; days?: unknown; dates?: unknown };
  const ints = (lo: number, hi: number) =>
    Array.isArray(s.days)
      ? [...new Set(s.days.filter((n): n is number => Number.isInteger(n) && n >= lo && n <= hi))].sort((a, b) => a - b)
      : [];
  if (s.kind === 'week' || s.kind === 'month') {
    const days = s.kind === 'week' ? ints(0, 6) : ints(1, 31);
    return days.length ? { kind: s.kind, days } : null;
  }
  if (s.kind === 'dates' && Array.isArray(s.dates)) {
    const dates = [...new Set(s.dates.filter((d): d is string => typeof d === 'string' && DATE_RE.test(d)))].sort();
    return dates.length ? { kind: 'dates', dates } : null;
  }
  return null;
}

function scheduleHits(s: RuleSchedule, day: string): boolean {
  if (s.kind === 'dates') return s.dates.includes(day);
  const d = new Date(toUtc(day));
  if (s.kind === 'week') return s.days.includes(d.getUTCDay());
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  return s.days.some((n) => Math.min(n, last) === d.getUTCDate());
}

/** Kuralın o gün vadesi var mı? */
export function ruleDueOn(r: PlanRule, day: string): boolean {
  const d = diffDays(r.anchorDate, day);
  if (d < 0) return false;
  return r.schedule ? scheduleHits(r.schedule, day) : d % r.intervalDays === 0;
}

/**
 * O gün vadesi olan ama o güne kopyası hiç üretilmemiş kurallar. Uygulamanın hiç açılmadığı gün kapanırken kullanılır:
 * kopya yok diye gün "boş" (hedefsiz) sayılıp zinciri kırmadan geçmesin.
 */
export function rulesDueWithoutCopy<R extends PlanRule>(tasks: Pick<PlanTask, 'ruleId' | 'planDate'>[], rules: R[], day: string): R[] {
  return rules.filter((r) => r.active && ruleDueOn(r, day) && !tasks.some((t) => t.ruleId === r.id && t.planDate === day));
}

/** Kaçırılınca ertesi güne devretmeyen kurallar: her gün, haftanın/ayın belirli günleri. */
export const skipsWhenMissed = (r: PlanRule) => (r.schedule ? r.schedule.kind !== 'dates' : r.intervalDays === 1);

/** Kuralın bugüne kadarki en son vade günü; henüz başlamadıysa null. */
export function lastDueDay(r: PlanRule, today: string): string | null {
  const d = diffDays(r.anchorDate, today);
  if (d < 0) return null;
  const s = r.schedule;
  if (!s) return addDays(r.anchorDate, d - (d % r.intervalDays));
  if (s.kind === 'dates') return s.dates.filter((x) => x >= r.anchorDate && x <= today).sort().at(-1) ?? null;
  for (let k = 0; k <= Math.min(d, 62); k++) if (scheduleHits(s, addDays(today, -k))) return addDays(today, -k);
  return null;
}

/**
 * Bugün kopyası üretilmesi gereken kurallar ve kopyanın vade günü.
 * Seyrek kurallarda (3/7/14 gün, seçili tarihler) uygulama vade günü açılmadıysa vade kaybolmaz; ilk açılışta üretilir.
 * Haftanın/ayın belirli günlerinde kaçırılan gün üretilmez; sıradaki günü bekler.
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
    const skips = skipsWhenMissed(rule);
    if (skips && dueDay !== today) continue;
    const covered = tasks.some(
      (t) =>
        t.ruleId === rule.id &&
        ((t.planDate !== null && t.planDate >= dueDay) || (!skips && t.status === 'pending')),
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
  // Günlük ve belirli günlere bağlı sabit görev devretmez; sıradaki vadesinde yenisi gelir. Diğerleri bugüne devreder.
  return rule && skipsWhenMissed(rule) ? 'skip' : 'carry';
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
