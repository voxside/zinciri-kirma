// Sabah kestirmesinin (/api/morning) sesli metni. Bağımlılıksız. Testler: tests/summary.test.mjs, tests/morning.test.mjs

export const MAX_BRIEF = 10_000;

/** Başlık + ayrıntıyı tek satırlık konuşma metnine çevirir: madde işareti, biçim ve emoji kalkar, satırlar cümle olur. */
export function spokenBrief(brief: { headline: string; body: string } | null): string {
  if (!brief) return '';
  const lines = [brief.headline, ...brief.body.split(/\r?\n/)]
    .map((raw) => ({
      item: /^\s*(?:[-*•–—]|\d{1,2}\))\s+/.test(raw),
      text: raw
        .replace(/^\s*(?:#{1,6}|>|[-*•–—]|\d{1,2}\))\s+/, '')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/\*\*|__|`/g, '')
        .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
        .replace(/\s+/g, ' ')
        .trim(),
    }))
    .filter((l) => /[\p{L}\p{N}]/u.test(l.text));
  let out = '';
  lines.forEach((l, i) => {
    out += l.text;
    if (i === lines.length - 1) return;
    // Arka arkaya maddeler virgülle, diğer satırlar noktayla bağlanır.
    if (!/[.!?…:;,]$/.test(l.text)) out += l.item && lines[i + 1].item ? ',' : '.';
    out += ' ';
  });
  return out.slice(0, MAX_BRIEF);
}

// ── Sabah kestirmesi (/api/morning) ─────────────────────────────────────────
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
/** Sesli okunacak listede en çok bu kadar görev adı söylenir; gerisi sayıyla. */
export const SPOKEN_TASKS = 12;

export interface MorningItem {
  title: string;
  /** HH:mm; saati yoksa null */
  time: string | null;
}

export interface MorningInput {
  /** YYYY-MM-DD */
  date: string;
  /** Dünden geriye sağlam gün sayısı */
  streak?: number;
  /** "cuma" gibi */
  weekday: string;
  brief: { headline: string; body: string } | null;
  /** Bugün bekleyen görevler (devredenler ve sabit görevler dahil), saat sırasıyla */
  tasks: MorningItem[];
  classes: MorningItem[];
  events: MorningItem[];
}

const speakable = (s: string) =>
  s
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

/** "a, b ve c" */
function joinTr(list: string[]): string {
  return list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} ve ${list.at(-1)}`;
}

const item = (x: MorningItem) => (x.time ? `${x.time} ${speakable(x.title)}` : speakable(x.title));

/**
 * Brifing çoğu zaman kendi selamıyla başlar ("Günaydın Kerem!"); metin zaten selamla açıldığı için o kısım atılır.
 * Yalnızca selam sözcüğü, ardından gelen en çok iki özel ad ve noktalama gider; cümlenin geri kalanı kalır.
 */
export function dropGreeting(text: string): string {
  const rest = text.replace(/^(?:[Gg]ünaydın|GÜNAYDIN|[İi]yi sabahlar|[Mm]erhaba|[Ss]elam)(?!\p{L})(?:\s+\p{Lu}[\p{L}'’]*){0,2}\s*[,.!…]*\s*/u, '');
  return rest ? rest[0].toLocaleUpperCase('tr-TR') + rest.slice(1) : '';
}

/** Alarmdan sonra Siri'nin okuyacağı metin: tarih, seri, günün brifingi, görevler, dersler ve takvim. */
export function morningSpeech(m: MorningInput): string {
  const [, mo, d] = m.date.split('-').map(Number);
  const day = m.weekday ? m.weekday[0].toLocaleUpperCase('tr-TR') + m.weekday.slice(1) : '';
  const parts = [`Günaydın. Bugün ${d} ${MONTHS[mo - 1]} ${day}.`.replace(' .', '.')];
  // Seri yoksa bir şey söylenmez: sabah ilk cümle suçluluk değil, plan olsun.
  if (m.streak && m.streak > 0) parts.push(`Zincirin ${m.streak} gündür sağlam.`);

  const brief = dropGreeting(spokenBrief(m.brief));
  parts.push(brief ? (/[.!?…]$/.test(brief) ? brief : `${brief}.`) : 'Bugünün brifingi henüz yazılmamış.');

  const tasks = m.tasks.filter((t) => speakable(t.title));
  if (!tasks.length) parts.push('Bugün için bekleyen görevin yok.');
  else {
    const named = tasks.slice(0, SPOKEN_TASKS).map(item);
    const rest = tasks.length - named.length;
    parts.push(`Bugün ${tasks.length} görevin var: ${joinTr(rest > 0 ? [...named, `${rest} görev daha`] : named)}.`);
  }
  if (m.classes.length) parts.push(`Derslerin: ${joinTr(m.classes.map(item))}.`);
  if (m.events.length) parts.push(`Takvimde: ${joinTr(m.events.map(item))}.`);
  return parts.join(' ').slice(0, MAX_BRIEF);
}
