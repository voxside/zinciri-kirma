// Takvim etkinliği → gün eşlemesi (uygulama ve sunucu ortak, bağımlılıksız).

export interface EventSpan {
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
}

const isUtcMidnight = (d: Date) => d.getTime() % 86_400_000 === 0;

/**
 * Etkinlik verilen günde mi? `localDay`, bir anı kullanıcının saat dilimindeki YYYY-MM-DD'ye çevirir.
 * Tüm gün etkinlikleri UTC gece yarısıyla yazılmışsa takvim tarihi UTC'den okunur (bitiş günü hariçtir).
 */
export function eventOnDay(e: EventSpan, day: string, localDay: (d: Date) => string): boolean {
  const start = new Date(e.starts_at);
  const end = e.ends_at ? new Date(e.ends_at) : null;
  const last = end && end.getTime() > start.getTime() ? new Date(end.getTime() - 1) : start;
  const toDay = e.all_day && isUtcMidnight(start) ? (d: Date) => d.toISOString().slice(0, 10) : localDay;
  return toDay(start) <= day && day <= toDay(last);
}
