// iCalendar (.ics) üretimi — RFC 5545. Apple Takvim ve Google Takvim içe aktarır. Bağımlılıksız. Testler: tests/ics.test.mjs

export interface IcsEvent {
  /** Kalıcı kimlik: aynı kayıt yeniden aktarılınca takvim onu günceller, ikincisini açmaz */
  id: string;
  title: string;
  description?: string;
  location?: string;
  /** YYYY-MM-DD */
  day: string;
  /** HH:mm — yoksa tüm gün */
  time?: string;
  /** Saatli kayıtta süre (dk) */
  minutes?: number;
  /** Tüm gün kayıtlarda son gün (dahil) */
  endDay?: string;
  /** Tekrar: RRULE değeri */
  rrule?: string;
}

export interface IcsOptions {
  now: Date;
  /** Saatlerin dilimi (Europe/Istanbul) ve UTC farkı (dk) */
  tz: string;
  offsetMin: number;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Metin alanı: ters bölü, noktalı virgül, virgül ve satır sonu kaçışlanır; denetim karakterleri atılır. */
export const escapeText = (s: string) =>
  s
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');

const bytes = (ch: string) => {
  const c = ch.codePointAt(0) ?? 0;
  return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
};
/** Satırlar en çok 75 bayt; devamı boşlukla başlar. Türkçe harf ve emoji ortadan bölünmez. */
export function foldLine(line: string): string {
  let out = '';
  let size = 0;
  for (const ch of line) {
    const n = bytes(ch);
    if (size + n > 75) {
      out += '\r\n ';
      size = 1;
    }
    out += ch;
    size += n;
  }
  return out;
}

const stamp = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
const compact = (day: string) => day.replace(/-/g, '');
export function shiftDay(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
/** Yerel duvar saati + dakika */
function wall(day: string, time: string, plus = 0): string {
  const d = new Date(Date.parse(`${day}T${time}:00Z`) + plus * 60_000);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00`;
}
const offsetText = (min: number) => `${min < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(min) / 60))}${pad(Math.abs(min) % 60)}`;

export function buildICSContent(events: readonly IcsEvent[], { now, tz, offsetMin }: IcsOptions): string {
  const list = events.filter((e) => DAY_RE.test(e.day) && e.title.trim());
  const timed = list.some((e) => e.time && TIME_RE.test(e.time));
  const zone = /^[A-Za-z0-9_+\-/]{1,40}$/.test(tz) ? tz : 'Europe/Istanbul';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zinciri Kirma//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  if (timed) {
    const off = offsetText(offsetMin);
    lines.push('BEGIN:VTIMEZONE', `TZID:${zone}`, 'BEGIN:STANDARD', 'DTSTART:19700101T000000', `TZOFFSETFROM:${off}`, `TZOFFSETTO:${off}`, 'END:STANDARD', 'END:VTIMEZONE');
  }
  for (const e of list) {
    lines.push('BEGIN:VEVENT', `UID:${e.id.replace(/[^A-Za-z0-9-]/g, '-')}@zinciri-kirma`, `DTSTAMP:${stamp(now)}`);
    if (e.time && TIME_RE.test(e.time)) {
      const min = Math.min(1440, Math.max(5, Math.round(e.minutes ?? 30)));
      lines.push(`DTSTART;TZID=${zone}:${wall(e.day, e.time)}`, `DTEND;TZID=${zone}:${wall(e.day, e.time, min)}`);
    } else {
      // Tüm gün: DTEND hariç tutulan ertesi gündür.
      const last = e.endDay && DAY_RE.test(e.endDay) && e.endDay > e.day ? e.endDay : e.day;
      lines.push(`DTSTART;VALUE=DATE:${compact(e.day)}`, `DTEND;VALUE=DATE:${compact(shiftDay(last, 1))}`, 'TRANSP:TRANSPARENT');
    }
    if (e.rrule) lines.push(`RRULE:${e.rrule}`);
    lines.push(`SUMMARY:${escapeText(e.title.trim())}`);
    if (e.description?.trim()) lines.push(`DESCRIPTION:${escapeText(e.description.trim())}`);
    if (e.location?.trim()) lines.push(`LOCATION:${escapeText(e.location.trim())}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

// ── Tekrar ──────────────────────────────────────────────────────────────────
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
export interface IcsRepeat {
  intervalDays: number;
  schedule?: { kind: 'week'; days: number[] } | { kind: 'month'; days: number[] } | { kind: 'dates'; dates: string[] } | null;
}
/** Rutin kuralının RRULE karşılığı; seçili tarihler tek tek kayıt olur (null). Ayın 31'i "ayın son günü" demektir. */
export function rruleOf(r: IcsRepeat): string | null {
  const s = r.schedule;
  if (!s) return r.intervalDays % 7 === 0 ? `FREQ=WEEKLY;INTERVAL=${r.intervalDays / 7}` : `FREQ=DAILY;INTERVAL=${r.intervalDays}`;
  if (s.kind === 'week') return `FREQ=WEEKLY;BYDAY=${s.days.map((d) => BYDAY[d]).join(',')}`;
  if (s.kind === 'month') return `FREQ=MONTHLY;BYMONTHDAY=${[...new Set(s.days.map((d) => (d === 31 ? -1 : d)))].join(',')}`;
  return null;
}
/** Haftalık ders: dönem sonuna kadar */
export const weeklyUntil = (weekday: number, until?: string) => `FREQ=WEEKLY;BYDAY=${BYDAY[weekday]}${until ? `;UNTIL=${compact(until)}T235959Z` : ''}`;

/** "Proje teslimi.ics" — dosya sistemlerinin kabul ettiği ad */
export const icsFileName = (title: string) => {
  const clean = title.replace(/[\\/:*?"<>|\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '');
  return `${clean || 'zinciri-kirma'}.ics`;
};
