// Tekrar kurallarının okunur adı ve form karşılığı.

import type { RuleSchedule } from '@/shared/day-plan';
import { WEEK_ORDER, WEEKDAY_ABBR } from '@/shared/schedule';
import { REPEAT_LABEL, type RecurringRule, type RepeatInterval } from '@/types/models';

export type RepeatMode = 'once' | `${RepeatInterval}` | RuleSchedule['kind'];

export interface RepeatValue {
  mode: RepeatMode;
  week: number[];
  month: number[];
  dates: string[];
}

export const ONCE: RepeatValue = { mode: 'once', week: [], month: [], dates: [] };

export function repeatOf(rule: Pick<RecurringRule, 'intervalDays' | 'schedule'> | undefined): RepeatValue {
  if (!rule) return ONCE;
  const s = rule.schedule;
  if (!s) return { ...ONCE, mode: String(rule.intervalDays) as RepeatMode };
  return {
    mode: s.kind,
    week: s.kind === 'week' ? s.days : [],
    month: s.kind === 'month' ? s.days : [],
    dates: s.kind === 'dates' ? s.dates : [],
  };
}

/** Formdaki seçimin kural karşılığı; tek sefer ya da gün seçilmemişse null. */
export function ruleRepeat(v: RepeatValue): { intervalDays: RepeatInterval; schedule: RuleSchedule | null } | null {
  // Özel günleri bilmeyen eski bir sürüm her gün üretmesin diye aralık 14 yazılır.
  const custom = (schedule: RuleSchedule) => ({ intervalDays: 14 as const, schedule });
  switch (v.mode) {
    case 'once':
      return null;
    case 'week':
      return v.week.length ? custom({ kind: 'week', days: [...v.week].sort((a, b) => a - b) }) : null;
    case 'month':
      return v.month.length ? custom({ kind: 'month', days: [...v.month].sort((a, b) => a - b) }) : null;
    case 'dates':
      return v.dates.length ? custom({ kind: 'dates', dates: [...v.dates].sort() }) : null;
    default:
      return { intervalDays: Number(v.mode) as RepeatInterval, schedule: null };
  }
}

export function repeatProblem(v: RepeatValue): string | null {
  return v.mode !== 'once' && !ruleRepeat(v) ? 'En az bir gün seç.' : null;
}

export function repeatLabel(rule: Pick<RecurringRule, 'intervalDays' | 'schedule'>): string {
  const s = rule.schedule;
  if (!s) return REPEAT_LABEL[rule.intervalDays];
  if (s.kind === 'week') return WEEK_ORDER.filter((d) => s.days.includes(d)).map((d) => WEEKDAY_ABBR[d]).join(', ');
  if (s.kind === 'month') return `Ayın ${s.days.join(', ')}. günü`;
  return s.dates.length === 1 ? 'Seçili gün' : `${s.dates.length} seçili gün`;
}
