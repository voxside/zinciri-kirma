// Dışarıdan okunabilen görev özeti. Bağımlılıksız. Testler: tests/summary.test.mjs

export interface Summary {
  streakDays: number;
  tasks: string[];
}

interface SummaryTask {
  title: string;
  status: string;
  planDate: string | null;
  hiddenAt?: string;
}

export const MAX_TASKS = 200;
export const MAX_TITLE = 200;

/** Bekleyen görevler (sıra korunur): önce bugün, sonra ileri günler, en son "Sonra". Kaçmış dersler girmez. */
export function buildSummary(streakDays: number, sorted: SummaryTask[], today: string): Summary {
  const open = sorted.filter((t) => t.status === 'pending' && !t.hiddenAt && t.title.trim());
  const groups = [
    open.filter((t) => t.planDate === today),
    open.filter((t) => t.planDate !== null && t.planDate > today),
    open.filter((t) => t.planDate === null),
  ];
  return {
    streakDays,
    tasks: groups
      .flat()
      .slice(0, MAX_TASKS)
      .map((t) => t.title.trim().slice(0, MAX_TITLE)),
  };
}
