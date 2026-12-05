// Dışarıdan okunabilen görev özeti. Bağımlılıksız. Testler: tests/summary.test.mjs

export interface Summary {
  streakDays: number;
  /** Günün brifingi, konuşma metni olarak. Yoksa boş. */
  brief: string;
  tasks: string[];
  /** Harcanabilir Halka (zincir kırılınca değişmez) */
  balance: number;
  /** Sahnedeki karakter; hiç yoksa Kor */
  character: string;
  /** Elde kalan ürünlerin adları (zincir kırılınca boşalır) */
  inventory: string[];
  /** Seçili ana kedi */
  activeMainCat: 'erkek' | 'kiz';
  /** saglam · kirik (onarım bekliyor) · onarildi */
  repairedChainStatus: 'saglam' | 'kirik' | 'onarildi';
  /** Eldeki figürlerin kazanç çarpanı ve ilgi alanı (ad → değer) */
  characterMultipliers: Record<string, number>;
  characterInterestTags: Record<string, string>;
  /** Son elle yazılan süre (dk); hiç yazılmadıysa null */
  customTimerMinutes: number | null;
  /** En yakın açık proje teslim tarihi (YYYY-MM-DD); yoksa null */
  deadlineDate: string | null;
}

export type Wallet = Omit<Summary, 'streakDays' | 'brief' | 'tasks'>;

/** En yakın teslim tarihi: önce bugünden sonrakiler, hepsi geçtiyse en son geçen. */
export function nearestDeadline(list: readonly { category: string; status: string; dueDate?: string }[], today: string): string | null {
  const open = list.filter((t) => t.category === 'project' && t.status === 'pending' && t.dueDate).map((t) => t.dueDate as string).sort();
  return open.find((d) => d >= today) ?? open.at(-1) ?? null;
}

interface SummaryTask {
  title: string;
  status: string;
  planDate: string | null;
  hiddenAt?: string;
}

export const MAX_TASKS = 200;
export const MAX_TITLE = 200;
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

/** Bekleyen görevler (sıra korunur): önce bugün, sonra ileri günler, en son "Sonra". Kaçmış dersler girmez. */
export function buildSummary(streakDays: number, brief: string, sorted: SummaryTask[], today: string, wallet: Wallet): Summary {
  const open = sorted.filter((t) => t.status === 'pending' && !t.hiddenAt && t.title.trim());
  const groups = [
    open.filter((t) => t.planDate === today),
    open.filter((t) => t.planDate !== null && t.planDate > today),
    open.filter((t) => t.planDate === null),
  ];
  return {
    streakDays,
    brief,
    tasks: groups
      .flat()
      .slice(0, MAX_TASKS)
      .map((t) => t.title.trim().slice(0, MAX_TITLE)),
    ...wallet,
    inventory: wallet.inventory.slice(0, MAX_TASKS),
  };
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

/** Alarmdan sonra Siri'nin okuyacağı metin: tarih, günün brifingi, görevler, dersler ve takvim. */
export function morningSpeech(m: MorningInput): string {
  const [, mo, d] = m.date.split('-').map(Number);
  const day = m.weekday ? m.weekday[0].toLocaleUpperCase('tr-TR') + m.weekday.slice(1) : '';
  const parts = [`Günaydın. Bugün ${d} ${MONTHS[mo - 1]} ${day}.`.replace(' .', '.')];

  const brief = spokenBrief(m.brief);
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
