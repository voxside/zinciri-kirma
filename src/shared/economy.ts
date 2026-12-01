// Halka ekonomisi: kazanç, zincir çarpanı, kıvılcım ve cüzdan. Bağımlılıksız. Testler: tests/economy.test.mjs
// Kazanç saklanmaz; zincir kayıtlarından hesaplanır. İşaret kaldırılınca Halka da geri gider, her cihaz aynı sonucu görür.
//
// Para politikası
// - Taban + zorluk: her görev 1 Halka + zorluk puanı.
// - Azalan getiri: günde ilk 6 görevin tabanı sayılır; zorluk puanının 12'ye kadarı tam, 24'e kadarı yarım, üstü sıfırdır.
// - Asıl ödül günün halkasıdır (tam +10, zor gün +5). Neredeyse boş bir günü kapatmak bonusun tamamını vermez.
// - Çarpan zincirle büyür, 1,5x'te durur. Kırılınca sıfırlanmaz, yarıya iner; ilk sağlam gün dönüş bonusu verir.
// - Kıvılcım nadir ve küçüktür (gelirin %10'undan az); güne göre sabittir, işareti kaldırıp yeniden denemek işe yaramaz.

/** Bu günden önceki günler eski jeton kuralıyla sayılır: kimse birikimini kaybetmez, geçmiş de şişmez. */
export const ECONOMY_START = '2026-12-03';

export const TASK_CAP = 6;
const FULL_POINTS = 12;
const HALF_POINTS = 24;
export const DAY_BONUS: Record<string, number> = { full: 10, saved: 5 };
const BONUS_POINTS = 6;
export const MOMENTUM_MAX = 10;
const STEP = 0.05;
export const COMEBACK = 8;
/** Zincir × figür üst sınırı */
export const COMBO_CAP = 3;

export interface EcoDay {
  status: string;
  earnedPoints: number;
  targetPoints: number;
  /** Biten görev sayısı */
  done: number;
  /** Figür çarpanı + sinerji (görev payı) */
  boost?: number;
  /** İlgi alanı çalışması: birim ve çarpanı */
  study?: number;
  studyBoost?: number;
}

const intact = (s: string) => s === 'full' || s === 'saved';

export const softPoints = (p: number) => {
  const x = Math.max(0, p);
  return Math.min(x, FULL_POINTS) + Math.max(0, Math.min(x, HALF_POINTS) - FULL_POINTS) * 0.5;
};
export const multiplierOf = (momentum: number) => 1 + STEP * Math.max(0, Math.min(MOMENTUM_MAX, momentum));

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

/** Günün n. görevinin kıvılcımı (0 = yok). Olasılık %6'dan başlar, zincirle en çok %10 olur. */
export function sparkOf(day: string, n: number, momentum: number): number {
  if (n < 1 || n > TASK_CAP) return 0;
  const h = hash(`kivilcim:${day}:${n}`);
  return h % 1000 < 60 + 4 * Math.min(MOMENTUM_MAX, momentum) ? 3 + (Math.floor(h / 1000) % 4) : 0;
}

export interface DayIncome {
  tasks: number;
  study: number;
  bonus: number;
  spark: number;
  comeback: number;
  total: number;
}

/** momentum: güne girerken biriken zincir gücü · back: kırılmadan sonraki ilk sağlam gün olabilir mi */
export function dayIncome(day: string, d: EcoDay, momentum: number, back: boolean): DayIncome {
  const m = multiplierOf(momentum);
  const tasks = Math.round((Math.min(d.done, TASK_CAP) + softPoints(d.earnedPoints)) * Math.min(COMBO_CAP, m * (d.boost ?? 1)));
  const study = Math.round((d.study ?? 0) * (d.studyBoost ?? 1));
  const weight = Math.max(0.3, Math.min(1, d.earnedPoints / BONUS_POINTS));
  const bonus = Math.round((DAY_BONUS[d.status] ?? 0) * weight * m);
  let spark = 0;
  for (let n = 1; n <= Math.min(d.done, TASK_CAP); n++) spark += sparkOf(day, n, momentum);
  const comeback = back && intact(d.status) ? COMEBACK : 0;
  return { tasks, study, bonus, spark, comeback, total: tasks + study + bonus + spark + comeback };
}

export interface Economy {
  /** Bugüne kadar basılan Halka (sandıklar hariç) */
  minted: number;
  today: DayIncome;
  /** Bugüne girerken zincir gücü (0–10) ve çarpanı */
  momentum: number;
  multiplier: number;
  /** Bugün halka tamamlanırsa dönüş bonusu var mı */
  comeback: boolean;
}

/** Eski kural: TP/10 (görev puanı + tam güne 5, zor güne 2,5). */
const legacy = (d: EcoDay) => Math.max(0, d.earnedPoints) + (d.status === 'full' ? 5 : d.status === 'saved' ? 2.5 : 0);

export function economyOf(days: Record<string, EcoDay>, today: string, live: EcoDay): Economy {
  let old = 0;
  let minted = 0;
  let momentum = 0;
  let back = false;
  for (const day of Object.keys(days).sort()) {
    if (day >= today) continue;
    const d = days[day];
    if (day < ECONOMY_START) old += legacy(d);
    else minted += dayIncome(day, d, momentum, back).total;
    if (intact(d.status)) {
      momentum = Math.min(MOMENTUM_MAX, momentum + 1);
      back = false;
    } else if (d.status === 'broken' && d.targetPoints > 0) {
      // Hiç görevi olmayan gün nötrdür. Geri dönüş bonusu, kaybedecek bir zinciri olan içindir.
      back = back || momentum >= 2;
      momentum = Math.floor(momentum / 2);
    }
  }
  const now = today < ECONOMY_START ? { tasks: Math.floor(legacy(live)), study: 0, bonus: 0, spark: 0, comeback: 0, total: Math.floor(legacy(live)) } : dayIncome(today, live, momentum, back);
  return { minted: Math.floor(old) + minted + now.total, today: now, momentum, multiplier: multiplierOf(momentum), comeback: back };
}

/** Hedefe yaklaşma: eksik Halka, sıradaki görevlerle kaç görev eder? `next`: bekleyen görevlerin zorluk puanları. */
export function tasksToGo(missing: number, next: readonly number[], day: string, live: EcoDay, e: Pick<Economy, 'momentum' | 'comeback'>, closesDay: boolean): number {
  if (missing <= 0) return 0;
  const start = dayIncome(day, live, e.momentum, e.comeback).total;
  let d = live;
  for (let i = 0; i < next.length; i++) {
    const last = closesDay && i === next.length - 1;
    d = { ...d, done: d.done + 1, earnedPoints: d.earnedPoints + next[i], status: last ? 'full' : d.status };
    if (dayIncome(day, d, e.momentum, e.comeback).total - start >= missing) return i + 1;
  }
  // Bugün yetmiyorsa ortalama göreve göre (kıvılcımsız, gün bonusunun görev payıyla)
  const gained = dayIncome(day, d, e.momentum, e.comeback).total - start;
  return next.length + Math.ceil((missing - gained) / (5 * multiplierOf(e.momentum)));
}
