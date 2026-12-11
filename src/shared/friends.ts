// Arkadaşlık, dürtme ve haftalık sıralama kuralları. Bağımlılıksız (testler doğrudan içe aktarır).
// Testler: tests/friends.test.mjs

// ── Davet kodu ────────────────────────────────────────────────────────────────
/** Sunucudaki new_friend_code() ile aynı biçim: ZNC- + 5 karakter (0/O/1/I yok). */
export const FRIEND_CODE_RE = /^ZNC-[A-HJ-NP-Z2-9]{5}$/;

/** Kullanıcının yazdığı kod: boşluklar atılır, büyük harfe çevrilir; "ZNC" ön eki yazılmadıysa eklenir. */
export function normalizeFriendCode(input: string): string {
  const s = input.replace(/\s+/g, '').toUpperCase();
  if (/^ZNC-?/.test(s)) return 'ZNC-' + s.replace(/^ZNC-?/, '');
  return s.length === 5 ? 'ZNC-' + s : s;
}

export const isFriendCode = (s: string) => FRIEND_CODE_RE.test(s);

// ── Dürtme mesajları ─────────────────────────────────────────────────────────
export type NudgeKey = 'dont_break' | 'keep_going' | 'almost_there';
export const NUDGE_TEXT: Record<NudgeKey, string> = {
  dont_break: 'Zinciri kırma!',
  keep_going: 'Harika gidiyorsun, devam!',
  almost_there: 'Bugünkü hedefe çok az kaldı!',
};
export const NUDGE_KEYS = Object.keys(NUDGE_TEXT) as NudgeKey[];
export const isNudgeKey = (s: unknown): s is NudgeKey => typeof s === 'string' && s in NUDGE_TEXT;

/** Bildirim başlığı ve gövdesi (sunucu da bunu kullanır). Ad yoksa "Bir arkadaşın". */
export function nudgePush(senderName: string | null | undefined, key: NudgeKey) {
  const name = (senderName ?? '').trim().slice(0, 24) || 'Bir arkadaşın';
  return { title: `${name} seni dürttü 👋`, body: NUDGE_TEXT[key], url: '/' };
}

// ── Akşam hatırlatması ───────────────────────────────────────────────────────
export function eveningReminder(streak: number) {
  return streak > 0
    ? { title: 'Zincirin tehlikede! 🔥', body: `${streak} günlük zincirini kırmamak için bugünkü görevlerini tamamla.`, url: '/' }
    : { title: 'Yeni bir zincir başlat! ⛓️', body: 'Bugün küçük bir adım at ve ilk halkayı ekle.', url: '/' };
}

/** "YYYY-MM-DD" verilen saat diliminde (varsayılan İstanbul). */
export function dayIn(date: Date, timeZone = 'Europe/Istanbul'): string {
  // en-CA biçimi YYYY-MM-DD verir.
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

// ── Hafta (Pazartesi başlar) ─────────────────────────────────────────────────
const parse = (d: string) => new Date(`${d}T12:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);
export const addDaysTo = (d: string, n: number) => {
  const x = parse(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fmt(x);
};

/** Haftanın Pazartesi'si. */
export function weekStart(day: string): string {
  const dow = parse(day).getUTCDay(); // 0 = Pazar
  return addDaysTo(day, -((dow + 6) % 7));
}

export interface DayRecord {
  status?: string;
  targetPoints?: number;
  earnedPoints?: number;
}

const intact = (s: string | undefined) => s === 'full' || s === 'saved' || s === 'frozen';
const pct = (x: number) => Math.max(0, Math.min(100, Math.round(x * 100)));

/**
 * Bu haftanın özeti: halkası sağlam gün sayısı (bugün tamamlandıysa o da) ve Pazartesi'den bugüne günlük yüzdelerin
 * ortalaması. Henüz yaşanmamış günler sayılmaz.
 */
export function weeklyStats(days: Readonly<Record<string, DayRecord>>, today: string, todayRate: number, todayIntact: boolean) {
  const start = weekStart(today);
  let active = 0;
  let sum = 0;
  let n = 0;
  for (let d = start; d <= today; d = addDaysTo(d, 1)) {
    n++;
    if (d === today) {
      if (todayIntact) active++;
      sum += Math.max(0, Math.min(100, todayRate));
      continue;
    }
    const r = days[d];
    if (intact(r?.status)) active++;
    const target = r?.targetPoints ?? 0;
    sum += target > 0 ? pct((r?.earnedPoints ?? 0) / target) : intact(r?.status) ? 100 : 0;
  }
  return { weekStartDate: start, activeDays: Math.min(7, active), avgCompletion: n ? Math.round(sum / n) : 0 };
}

// ── Arkadaşa giden özet ──────────────────────────────────────────────────────
export interface SocialSummary {
  display_name: string | null;
  selected_character_id: string | null;
  current_streak: number;
  daily_completion_rate: number;
  stats_day: string;
  weekly_active_days: number;
  weekly_avg_completion: number;
  week_start_date: string;
}

export const summaryKey = (s: SocialSummary) => JSON.stringify(s);

// ── Sıralama ─────────────────────────────────────────────────────────────────
export interface LeaderInput {
  id: string;
  name: string;
  characterId: string | null;
  streak: number;
  weeklyActiveDays: number;
  weeklyAvgCompletion: number;
  weekStartDate: string | null;
  isMe: boolean;
}
export interface LeaderRow extends LeaderInput {
  rank: number;
}

/**
 * Bu haftanın sıralaması: aktif gün ↓, ortalama yüzde ↓, zincir ↓, ad. Haftası eski (geçen hafta yazılmış) satırın
 * haftalık değerleri 0 sayılır. Tamamen eşit olanlar aynı sırayı paylaşır.
 */
export function weeklyLeaderboard(rows: readonly LeaderInput[], today: string): LeaderRow[] {
  const week = weekStart(today);
  const fresh = rows.map((r) => (r.weekStartDate === week ? r : { ...r, weeklyActiveDays: 0, weeklyAvgCompletion: 0 }));
  const cmp = (a: LeaderInput, b: LeaderInput) =>
    b.weeklyActiveDays - a.weeklyActiveDays || b.weeklyAvgCompletion - a.weeklyAvgCompletion || b.streak - a.streak;
  const sorted = [...fresh].sort((a, b) => cmp(a, b) || a.name.localeCompare(b.name, 'tr'));
  const out: LeaderRow[] = [];
  sorted.forEach((r, i) => {
    const prev = out[i - 1];
    out.push({ ...r, rank: prev && cmp(prev, r) === 0 ? prev.rank : i + 1 });
  });
  return out;
}

/** Arkadaşın bugünkü yüzdesi: başka günün değeri "bugün" gösterilmez. */
export const rateForToday = (rate: number | null | undefined, statsDay: string | null | undefined, today: string) =>
  statsDay === today ? (rate ?? 0) : 0;

// ── İstek hataları ───────────────────────────────────────────────────────────
export type RequestBlock = 'invalid' | 'self' | 'not_found' | 'friends' | 'pending_out' | 'pending_in' | null;
export const REQUEST_ERROR: Record<Exclude<RequestBlock, null>, string> = {
  invalid: 'Kod ZNC-XXXXX biçiminde olmalı.',
  self: 'Bu senin kendi kodun.',
  not_found: 'Bu koda sahip kimse bulunamadı.',
  friends: 'Zaten arkadaşsınız.',
  pending_out: 'Bu kişiye zaten istek gönderdin, yanıt bekleniyor.',
  pending_in: 'Bu kişi sana zaten istek göndermiş. Gelen İstekler’den kabul edebilirsin.',
};
