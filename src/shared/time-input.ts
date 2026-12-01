// Elle saat ve süre girişi. Bağımlılıksız. Testler: tests/time-input.test.mjs

const pad = (n: number) => String(n).padStart(2, '0');

/** Yazılan saat ve dakika parçaları → "HH:mm"; ikisi de boşsa null, geçersizse undefined. Dakika boşsa 00. */
export function composeTime(hour: string, minute: string): string | null | undefined {
  const h = hour.trim();
  const m = minute.trim();
  if (!h && !m) return null;
  if (!/^\d{1,2}$/.test(h) || !/^\d{0,2}$/.test(m)) return undefined;
  const hh = Number(h);
  const mm = Number(m || 0);
  return hh <= 23 && mm <= 59 ? `${pad(hh)}:${pad(mm)}` : undefined;
}

/** Saat kutusuna yapıştırılan "15:30", "1530", "9.05" gibi yazımlar. Tam saat değilse null. */
export function pastedTime(text: string): string | null {
  const t = text.trim();
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(t) ?? /^(\d{2})(\d{2})$/.exec(t);
  return m ? (composeTime(m[1], m[2]) ?? null) : null;
}

export const MAX_MINUTES = 24 * 60;

/** Elle yazılan dakika: boşsa null, 1…üst sınır dışındaysa undefined. */
export function parseMinutes(text: string, max = MAX_MINUTES): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d{1,5}$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 1 && n <= max ? n : undefined;
}

/** "45 dk", "1 sa", "1 sa 35 dk" */
export function minuteLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h && `${h} sa`, (m || !h) && `${m} dk`].filter(Boolean).join(' ');
}

export const onlyDigits = (text: string, max: number) => text.replace(/\D/g, '').slice(0, max);

/** "2026-12" ayının yıl ve ay numarası üzerinden sıçrama */
export const monthAt = (year: number, month: number) => `${year}-${pad(month)}`;
