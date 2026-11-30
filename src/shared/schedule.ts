// Haftalık ders programı kuralları — uygulama ve sunucu ortak, bağımlılıksız.
// Testler: tests/schedule.test.mjs
//
// Ders tanımı (blok) haftada bir tekrar eder. Her ders günü için bir görev kopyası üretilir;
// kopya, görevin sourceRef alanındaki "class:<blok id>" ile bloğa bağlanır. Kopyanın durumu:
//   done → katıldım · skipped → ders yok (zinciri etkilemez) · geçmişte pending → kaçırıldı (devretmez)

export interface ScheduleBlock {
  id: string;
  /** 0 = Pazar … 6 = Cumartesi */
  weekday: number;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  title: string;
  code?: string;
  room?: string;
  teacher?: string;
  validFrom: string; // YYYY-MM-DD
  validUntil?: string;
  deletedAt?: string;
}

export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const WEEKDAY_LONG = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
export const WEEKDAY_ABBR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

const PREFIX = 'class:';
export const classRef = (blockId: string) => PREFIX + blockId;
export const classBlockId = (sourceRef: string | null | undefined): string | null =>
  sourceRef?.startsWith(PREFIX) ? sourceRef.slice(PREFIX.length) : null;

export function weekdayOf(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
export const durationMinutes = (b: Pick<ScheduleBlock, 'startTime' | 'endTime'>) =>
  toMinutes(b.endTime) - toMinutes(b.startTime);

export function isBlockOn(b: ScheduleBlock, day: string): boolean {
  return (
    !b.deletedAt && b.weekday === weekdayOf(day) && b.validFrom <= day && (!b.validUntil || day <= b.validUntil)
  );
}

export function blocksOn<B extends ScheduleBlock>(blocks: B[], day: string): B[] {
  return blocks.filter((b) => isBlockOn(b, day)).sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/** Bugün için kopyası henüz üretilmemiş dersler. */
export function missingClasses<B extends ScheduleBlock>(
  tasks: { sourceRef?: string | null; planDate: string | null }[],
  blocks: B[],
  day: string,
): B[] {
  return blocksOn(blocks, day).filter(
    (b) => !tasks.some((t) => t.planDate === day && t.sourceRef === classRef(b.id)),
  );
}

/** Aynı gün, kesişen saat ve kesişen dönem. */
export function conflicts<B extends ScheduleBlock>(blocks: B[], x: Omit<ScheduleBlock, 'title'>): B[] {
  return blocks.filter(
    (b) =>
      b.id !== x.id &&
      !b.deletedAt &&
      b.weekday === x.weekday &&
      b.startTime < x.endTime &&
      x.startTime < b.endTime &&
      (!b.validUntil || x.validFrom <= b.validUntil) &&
      (!x.validUntil || b.validFrom <= x.validUntil),
  );
}

export interface Attendance {
  attended: number;
  missed: number;
  cancelled: number;
}

export function attendance(
  tasks: { sourceRef?: string | null; planDate: string | null; status: string }[],
  blockId: string,
  today: string,
): Attendance {
  const a: Attendance = { attended: 0, missed: 0, cancelled: 0 };
  const ref = classRef(blockId);
  for (const t of tasks) {
    if (t.sourceRef !== ref || !t.planDate) continue;
    if (t.status === 'done') a.attended++;
    else if (t.status === 'skipped') a.cancelled++;
    else if (t.planDate < today) a.missed++;
  }
  return a;
}

// ── Metinden içe aktarma ───────────────────────────────────────────────────
export interface ParsedClass {
  weekday: number;
  startTime: string;
  endTime: string;
  title: string;
  code?: string;
  room?: string;
  teacher?: string;
}

const fold = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

const DAY_BY_NAME = new Map<string, number>();
WEEKDAY_LONG.forEach((n, i) => DAY_BY_NAME.set(fold(n), i));
WEEKDAY_ABBR.forEach((n, i) => DAY_BY_NAME.set(fold(n), i));

/** "9:00" / "09.00" / "9" → "09:00"; geçersizse null. */
export function normalizeTime(raw: string): string | null {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(raw.trim());
  if (!m) return null;
  const h = +m[1];
  const min = +(m[2] ?? 0);
  return h <= 23 && min <= 59 ? `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` : null;
}

/**
 * Satır biçimi:  Gün Saat-Saat [KOD] Ders adı | Salon | Hoca
 * Örn:           Pazartesi 09:00-13:00 ABC101 Örnek Ders | E007 | Dr. Örnek
 * Kod: en az iki rakam içeren, büyük harfle başlayan ilk kelime.
 */
export function parseSchedule(text: string): { classes: ParsedClass[]; errors: string[] } {
  const classes: ParsedClass[] = [];
  const errors: string[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const raw = line.trim();
    if (!raw) return;
    const fail = (why: string) => errors.push(`${i + 1}. satır: ${why}`);
    const [main, room, teacher] = raw.split('|').map((x) => x.trim());
    const m = /^(\S+)\s+(\d{1,2}(?:[:.]\d{2})?)\s*[-–]\s*(\d{1,2}(?:[:.]\d{2})?)\s+(.+)$/.exec(main);
    if (!m) return fail('“Gün 09:00-13:00 Ders adı” biçiminde değil');
    const weekday = DAY_BY_NAME.get(fold(m[1].replace(/[.,:]$/, '')));
    if (weekday === undefined) return fail(`“${m[1]}” bir gün adı değil`);
    const startTime = normalizeTime(m[2]);
    const endTime = normalizeTime(m[3]);
    if (!startTime || !endTime) return fail('saat geçersiz');
    if (endTime <= startTime) return fail('bitiş saati başlangıçtan sonra olmalı');
    const words = m[4].split(/\s+/);
    const hasCode = words.length > 1 && /^\p{Lu}/u.test(words[0]) && (words[0].match(/\d/g) ?? []).length >= 2;
    classes.push({
      weekday,
      startTime,
      endTime,
      code: hasCode ? words[0] : undefined,
      title: hasCode ? words.slice(1).join(' ') : m[4],
      room: room || undefined,
      teacher: teacher || undefined,
    });
  });
  return { classes, errors };
}
