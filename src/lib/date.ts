import { addDays, diffDays } from '@/shared/day-plan';
import { getCurrentAppTime } from './app-time';

export { addDays, diffDays };

const pad = (n: number) => String(n).padStart(2, '0');

/** Yerel saate göre YYYY-MM-DD (varsayılan: uygulama saati). */
export function dayKey(d: Date = getCurrentAppTime()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Günün yerel gece yarısı (ISO). Otomatik değişikliklerin (devir, sabit kopya, gün kapanışı) zaman damgası:
 * her cihazda aynı olur ve o gün elle yapılan hiçbir işaretlemeyi ezmez.
 */
export const dayStamp = (day: string) => parseDay(day).toISOString();

/** a..b arası (ikisi dahil) gün anahtarları. */
export function daysBetween(a: string, b: string): string[] {
  const out: string[] = [];
  for (let k = a; k <= b; k = addDays(k, 1)) out.push(k);
  return out;
}

const WEEKDAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const WEEKDAYS_SHORT = ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'];
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

export function formatLongDate(key: string): string {
  const d = parseDay(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${WEEKDAYS[d.getDay()]}`;
}

export function weekdayShort(key: string): string {
  return WEEKDAYS_SHORT[parseDay(key).getDay()];
}

export function formatTime(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function greeting(now: Date = getCurrentAppTime()): string {
  const h = now.getHours();
  if (h < 5) return 'Hâlâ ayaktasın';
  if (h < 12) return 'Günaydın';
  if (h < 18) return 'İyi günler';
  return 'İyi akşamlar';
}
