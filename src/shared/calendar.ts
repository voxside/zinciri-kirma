// Takvim ızgarası (Pazartesi başlar) — bağımlılıksız. Testler: tests/calendar.test.mjs

const DAY = 86_400_000;
const utc = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const key = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const monthOf = (day: string) => day.slice(0, 7);

/** Ayın (YYYY-MM) haftaları; ay dışı günlerle tamamlanır. */
export function monthWeeks(month: string): string[][] {
  const first = utc(`${month}-01`);
  const start = first - ((new Date(first).getUTCDay() + 6) % 7) * DAY;
  const weeks: string[][] = [];
  for (let w = start; w === start || monthOf(key(w)) === month; w += 7 * DAY) {
    weeks.push(Array.from({ length: 7 }, (_, i) => key(w + i * DAY)));
  }
  return weeks;
}

export function weekOf(day: string): string[] {
  const t = utc(day);
  const start = t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
  return Array.from({ length: 7 }, (_, i) => key(start + i * DAY));
}

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  return key(Date.UTC(y, m - 1 + n, 1)).slice(0, 7);
}

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}
