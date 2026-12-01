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
