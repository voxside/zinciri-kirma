// Proje hatırlatma planı: teslim tarihi ve çalışma süresine göre her güne bir çalışma oturumu.
// Bilinçli olarak bağımlılıksız. Testler: tests/project-plan.test.mjs
// Ekonomiye (puan, halka, XP) dokunmaz: oturum sıradan bir "yapılacak" görevidir, puanı da öyle hesaplanır.

const utc = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const diffDays = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 86_400_000);

export interface PlanProject {
  id: string;
  category: string;
  status: string;
  dueDate?: string;
  effortMinutes?: number;
  spanDays?: number;
  progress?: number;
  hiddenAt?: string;
}

export interface PlanSession {
  sourceRef?: string;
  planDate: string | null;
  status: string;
}

export const sessionRef = (projectId: string) => `project:${projectId}`;
export const sessionProjectId = (ref: string | undefined | null) => (ref?.startsWith('project:') ? ref.slice(8) : null);

/** Proje otomatik planlanır mı: açık, teslim tarihi ya da çalışma süresi var, teslim günü geçmemiş. */
export function wantsSessions(p: PlanProject, today: string): boolean {
  if (p.category !== 'project' || p.status === 'done' || p.hiddenAt) return false;
  if ((p.progress ?? 0) >= 100) return false;
  if (!p.dueDate && !p.effortMinutes) return false;
  return !p.dueDate || p.dueDate >= today;
}

/**
 * Bugün için oturum süresi (dk): kalan çalışma ÷ kalan gün. Süre yoksa 30 dk.
 * Sınırlar: en az 15, en çok 180 dk (gün tek projeye boğulmasın).
 */
export function dailyMinutes(p: PlanProject, today: string): number {
  const left = p.effortMinutes ? Math.round(p.effortMinutes * (1 - Math.min(100, p.progress ?? 0) / 100)) : 0;
  if (!left) return 30;
  const byDue = p.dueDate ? diffDays(today, p.dueDate) + 1 : 0;
  const days = byDue > 0 ? byDue : p.spanDays && p.spanDays > 0 ? p.spanDays : 7;
  return Math.max(15, Math.min(180, Math.round(left / days)));
}

/** Oturum bitince projeye eklenecek ilerleme (yüzde). Süre bilinmiyorsa her oturum %10. */
export function sessionGain(p: PlanProject, minutes: number | undefined): number {
  if (!p.effortMinutes || !minutes) return 10;
  return Math.max(1, Math.round((minutes / p.effortMinutes) * 100));
}

/** Bugün oturumu eksik olan projeler (aynı projeye günde en fazla bir oturum; silinen/atlanan da sayılır). */
export function projectsNeedingSession<P extends PlanProject>(tasks: (P & PlanSession)[], today: string): P[] {
  const has = new Set<string>();
  for (const t of tasks) {
    const id = sessionProjectId(t.sourceRef);
    if (id && t.planDate === today) has.add(id);
  }
  return tasks.filter((p) => wantsSessions(p, today) && !has.has(p.id));
}
