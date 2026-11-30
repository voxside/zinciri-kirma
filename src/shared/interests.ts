// İlgi alanları: haftalık süre hedefi ve haftalık zincir — uygulama ve sunucu ortak, bağımlılıksız.
// Testler: tests/interests.test.mjs
//
// Hafta Pazartesi 00:00 – Pazar 23:59'dur. Haftalık hedef GÜNLÜK zincire karışmaz: bir gün çalışılmaması hiçbir
// şeyi kırmaz. Hafta kapandığında toplam süre hedefin altındaysa o haftanın halkası kırılır; hedef dolduğu anda
// halka mühürlenir (süre kaydı silinir ya da o haftanın hedefi yükseltilirse yeniden açılır). Hafta ortasında başlanan ilk hafta hazırlık sayılır, kırılmaz.

export interface WeekTarget {
  /** Geçerli olduğu ilk hafta (Pazartesi, YYYY-MM-DD) */
  from: string;
  /** Haftalık hedef (dk); 0 = hedef yok / ara verildi */
  min: number;
}

export interface InterestLike {
  id: string;
  name: string;
  /** Başlangıç günü */
  startDay: string;
  /** Hedef geçmişi: hedef değişince geçmiş haftalar yeniden yargılanmaz */
  targets: WeekTarget[];
}

export interface SessionLike {
  interestId: string;
  day: string;
  minutes: number;
  deletedAt?: string;
}

export const MAX_TARGET_MIN = 60 * 80;
export const MAX_SESSION_MIN = 12 * 60;

const DAY = 86_400_000;
const utc = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const plus = (day: string, n: number) => new Date(utc(day) + n * DAY).toISOString().slice(0, 10);

/** Günün içinde bulunduğu haftanın Pazartesi'si. */
export function weekStart(day: string): string {
  return plus(day, -((new Date(utc(day)).getUTCDay() + 6) % 7));
}
export const nextWeek = (week: string, n = 1) => plus(week, 7 * n);

/** Bugün dahil haftanın bitimine kalan gün (Pzt 7 … Paz 1). */
export const daysLeftInWeek = (today: string) => 7 - Math.round((utc(today) - utc(weekStart(today))) / DAY);

export function targetFor(targets: WeekTarget[], week: string): number {
  let best: WeekTarget | undefined;
  for (const t of targets) if (t.from <= week && (!best || t.from >= best.from)) best = t;
  return best?.min ?? 0;
}

/** Bu haftadan itibaren yeni hedef; geçmiş haftaların hedefi korunur. */
export function withTarget(targets: WeekTarget[], week: string, min: number): WeekTarget[] {
  const clean = Math.max(0, Math.min(MAX_TARGET_MIN, Math.round(min)));
  return [...targets.filter((t) => t.from < week), { from: week, min: clean }];
}

export function minutesInWeek(sessions: SessionLike[], interestId: string, week: string): number {
  const end = nextWeek(week);
  let sum = 0;
  for (const s of sessions) {
    if (s.interestId === interestId && !s.deletedAt && s.day >= week && s.day < end) sum += s.minutes;
  }
  return sum;
}

/** open: sürüyor · sealed: hedef doldu · broken: hafta hedefin altında kapandı · grace: hazırlık haftası · none: hedef yok */
export type WeekState = 'open' | 'sealed' | 'broken' | 'grace' | 'none';

export interface WeekProgress {
  week: string;
  target: number;
  minutes: number;
  remaining: number;
  /** 0..1 */
  progress: number;
  state: WeekState;
  /** Haftanın son günlerinde yetişme riski (yumuşak uyarı) */
  risky: boolean;
}

export function weekProgress(i: InterestLike, sessions: SessionLike[], week: string, today: string): WeekProgress {
  const target = targetFor(i.targets, week);
  const minutes = minutesInWeek(sessions, i.id, week);
  const remaining = Math.max(0, target - minutes);
  const current = weekStart(today);
  let state: WeekState;
  if (target <= 0 || week < weekStart(i.startDay)) state = 'none';
  else if (minutes >= target) state = 'sealed';
  else if (week >= current) state = 'open';
  else state = week === weekStart(i.startDay) && i.startDay > week ? 'grace' : 'broken';

  let risky = false;
  if (state === 'open' && week === current) {
    const left = daysLeftInWeek(today);
    // Son gün her eksik risklidir; son üç günde günlük pay olağan temponun 1,5 katını aşarsa risklidir.
    risky = left === 1 || (left <= 3 && remaining / left > (target / 7) * 1.5);
  }
  return { week, target, minutes, remaining, progress: target > 0 ? Math.min(1, minutes / target) : 0, state, risky };
}

/** Son n haftanın halkaları, eskiden yeniye. */
export function weekLinks(i: InterestLike, sessions: SessionLike[], today: string, n: number): WeekProgress[] {
  const current = weekStart(today);
  return Array.from({ length: n }, (_, k) => weekProgress(i, sessions, nextWeek(current, k - n + 1), today));
}

/** Kesintisiz mühürlü hafta sayısı. Süren hafta ve hazırlık/hedefsiz haftalar seriyi bitirmez. */
export function weekStreak(i: InterestLike, sessions: SessionLike[], today: string): number {
  const first = weekStart(i.startDay);
  let n = 0;
  for (let w = weekStart(today); w >= first; w = nextWeek(w, -1)) {
    const s = weekProgress(i, sessions, w, today).state;
    if (s === 'broken') break;
    if (s === 'sealed') n++;
  }
  return n;
}

/** 75 → "1s 15dk" */
export function formatMinutes(min: number): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  return h ? (m % 60 ? `${h}s ${m % 60}dk` : `${h}s`) : `${m}dk`;
}

// ── Mentor takibi ───────────────────────────────────────────────────────────
export type SignalKind = 'risk' | 'broken' | 'neglected' | 'tunnel' | 'behind';
export interface MentorSignal {
  kind: SignalKind;
  interestId: string;
  name: string;
  text: string;
}

const NEGLECT_DAYS = 10;
const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / DAY);

/** Rotadan sapma işaretleri: yapay zekâ olmadan, kayıtlardan hesaplanır. Önemliden önemsize. */
export function mentorSignals(list: InterestLike[], sessions: SessionLike[], today: string): MentorSignal[] {
  const week = weekStart(today);
  const active = list.filter((i) => targetFor(i.targets, week) > 0);
  const out: MentorSignal[] = [];
  const recent = new Map<string, number>();
  const from = plus(today, -13);
  for (const s of sessions) {
    if (!s.deletedAt && s.day >= from && s.day <= today) recent.set(s.interestId, (recent.get(s.interestId) ?? 0) + s.minutes);
  }
  const total = active.reduce((a, i) => a + (recent.get(i.id) ?? 0), 0);

  for (const i of active) {
    const p = weekProgress(i, sessions, week, today);
    const left = daysLeftInWeek(today);
    if (p.risky) {
      out.push({
        kind: 'risk', interestId: i.id, name: i.name,
        text: `${i.name}: hafta bitmeden ${formatMinutes(p.remaining)} kaldı (${left === 1 ? 'son gün' : `${left} gün`}).`,
      });
    } else if (p.state === 'open' && left <= 4 && p.progress < 0.25) {
      out.push({ kind: 'behind', interestId: i.id, name: i.name, text: `${i.name}: haftanın yarısı geçti, hedefin %${Math.round(p.progress * 100)}'i tamam.` });
    }
    const prev = weekProgress(i, sessions, nextWeek(week, -1), today);
    if (prev.state === 'broken') {
      out.push({ kind: 'broken', interestId: i.id, name: i.name, text: `${i.name}: geçen haftanın halkası kırıldı (${formatMinutes(prev.minutes)} / ${formatMinutes(prev.target)}).` });
    }
    const last = sessions.reduce((a, s) => (s.interestId === i.id && !s.deletedAt && s.day > a && s.day <= today ? s.day : a), i.startDay);
    const gap = daysBetween(last, today);
    if (gap >= NEGLECT_DAYS) out.push({ kind: 'neglected', interestId: i.id, name: i.name, text: `${i.name}: ${gap} gündür kayıt yok.` });
    const share = total > 0 ? (recent.get(i.id) ?? 0) / total : 0;
    if (active.length > 1 && total >= 120 && share >= 0.8) {
      const others = active.filter((o) => o.id !== i.id && (recent.get(o.id) ?? 0) < targetFor(o.targets, week) * 0.5);
      if (others.length) {
        out.push({
          kind: 'tunnel', interestId: i.id, name: i.name,
          text: `Son 2 haftanın %${Math.round(share * 100)}'i ${i.name}; ihmal edilen: ${others.map((o) => o.name).join(', ')}.`,
        });
      }
    }
  }
  const order: SignalKind[] = ['risk', 'broken', 'tunnel', 'neglected', 'behind'];
  return out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

// ── Kronometre ──────────────────────────────────────────────────────────────
/** Geçen süre (dk, aşağı yuvarlanır); unutulan kronometre üst sınırda kesilir. */
export function timerMinutes(startedAt: number, now: number): number {
  return Math.max(0, Math.min(MAX_SESSION_MIN, Math.floor((now - startedAt) / 60_000)));
}
