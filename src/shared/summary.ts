// Sabah kestirmesinin (/api/morning) sesli metni. Bağımlılıksız. Testler: tests/summary.test.mjs, tests/morning.test.mjs
//
// Okunanlar yalnızca: tarih, günlük akış (halkanın ön yüzü), güne özel işler (arka yüz) ve brifingin haber bölümleri.
// Selam kestirmenin kendisinde; seri, dersler, takvim ve brifingin geri kalanı (görev özeti gibi) tekrar olmasın diye okunmaz.

export const MAX_BRIEF = 10_000;
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
/** Sesli okunacak listede en çok bu kadar görev adı söylenir; gerisi sayıyla. */
export const SPOKEN_TASKS = 12;
/** Bir haber bölümünden en çok bu kadar madde okunur. */
export const NEWS_PER_SECTION = 3;

export interface MorningItem {
  title: string;
  /** HH:mm; saati yoksa null */
  time: string | null;
}

export interface MorningInput {
  /** YYYY-MM-DD */
  date: string;
  /** "cuma" gibi */
  weekday: string;
  /** En son brifing (bugünün ya da dünün) */
  brief: { day?: string; headline: string; body: string } | null;
  /** Günlük akış (ön yüz): bugün bekleyen, devreden ve sabit görevler, saat sırasıyla */
  flow: MorningItem[];
  /** Güne özel işler (arka yüz), saat sırasıyla */
  special: MorningItem[];
}

const speakable = (s: string) =>
  s
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/[^\s)]+/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

/** "a, b ve c" */
function joinTr(list: string[]): string {
  return list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} ve ${list.at(-1)}`;
}

const item = (x: MorningItem) => (x.time ? `${x.time} ${speakable(x.title)}` : speakable(x.title));
const sentence = (s: string) => (/[.!?…]$/.test(s) ? s : `${s}.`);

// ── Brifingin haber bölümleri ───────────────────────────────────────────────
/** Haber sayılan bölüm başlıkları (rutin: Moda & tekstil, Tasarım yarışmaları, Yaklaşan defileler). */
const NEWS_RE = /haber|gündem|manşet|moda|tekstil|yarışma|defile/i;
const BULLET = /^\s*(?:[-*•–—]|\d{1,2}[.)])\s+/;

export interface NewsSection {
  title: string;
  items: string[];
}

/** Bölüm başlığı satırı mı? "## Başlık", "**Başlık**" ya da madde olmayan, iki noktayla biten kısa satır. */
function headingOf(line: string): string | null {
  const md = /^\s*#{1,6}\s+(.+?)\s*:?\s*$/.exec(line);
  if (md) return md[1];
  const bold = /^\s*\*\*(.+?)\*\*\s*:?\s*$/.exec(line);
  if (bold) return bold[1];
  if (!BULLET.test(line)) {
    const colon = /^\s*([^:]{2,60}?)\s*:\s*$/.exec(line);
    if (colon) return colon[1];
  }
  return null;
}

/** Brifing metninden yalnızca haber bölümleri: başlık + maddeler (bağlantı, biçim ve emoji atılır). */
export function briefNews(body: string): NewsSection[] {
  const sections: NewsSection[] = [];
  let current: NewsSection | null = null;
  for (const raw of body.split(/\r?\n/)) {
    const title = headingOf(raw);
    if (title !== null) {
      current = { title: speakable(title), items: [] };
      sections.push(current);
      continue;
    }
    // Madde olmayan "Moda & tekstil: X" satırı: başlık ve tek madde aynı satırda.
    const inline = BULLET.test(raw) ? null : /^\s*([^:]{2,40}?)\s*:\s+(.+)$/.exec(raw);
    if (inline && NEWS_RE.test(inline[1])) {
      current = { title: speakable(inline[1]), items: [] };
      sections.push(current);
      const text = speakable(inline[2]);
      if (text) current.items.push(text);
      continue;
    }
    const text = speakable(raw.replace(BULLET, ''));
    if (current && /[\p{L}\p{N}]/u.test(text)) current.items.push(text);
  }
  return sections
    .filter((s) => NEWS_RE.test(s.title) && s.items.length)
    .map((s) => ({ title: s.title, items: s.items.slice(0, NEWS_PER_SECTION) }));
}

/** "Moda & tekstil" → "Moda ve tekstil"; yalnızca "Haberler" ise başlık söylenmez. */
const spokenTitle = (t: string) => (/^haberler?$/i.test(t) ? '' : t.replace(/\s*&\s*/g, ' ve '));

// ── Sabah metni ──────────────────────────────────────────────────────────────
function taskLine(lead: string, list: MorningItem[]): string {
  const named = list.slice(0, SPOKEN_TASKS).map(item);
  const rest = list.length - named.length;
  return `${lead}: ${joinTr(rest > 0 ? [...named, `${rest} iş daha`] : named)}.`;
}

/** Alarmdan sonra Siri'nin okuyacağı metin: tarih, günlük akış, güne özel işler ve brifingten haberler. */
export function morningSpeech(m: MorningInput): string {
  const [, mo, d] = m.date.split('-').map(Number);
  const day = m.weekday ? m.weekday[0].toLocaleUpperCase('tr-TR') + m.weekday.slice(1) : '';
  const parts = [`Bugün ${d} ${MONTHS[mo - 1]} ${day}.`.replace(' .', '.')];

  const flow = m.flow.filter((t) => speakable(t.title));
  parts.push(flow.length ? taskLine(`Günlük akışta ${flow.length} iş var`, flow) : 'Günlük akışta bekleyen iş yok.');
  const special = m.special.filter((t) => speakable(t.title));
  if (special.length) parts.push(taskLine('Güne özel işlerin', special));

  const news = m.brief ? briefNews(m.brief.body) : [];
  if (news.length) {
    parts.push(m.brief?.day && m.brief.day !== m.date ? 'Dünkü brifingten haberler.' : 'Haberler.');
    for (const s of news) {
      const title = spokenTitle(s.title);
      const text = s.items.map(sentence).join(' ');
      parts.push(title ? `${title}: ${text}` : text);
    }
  }
  return parts.join(' ').slice(0, MAX_BRIEF);
}
