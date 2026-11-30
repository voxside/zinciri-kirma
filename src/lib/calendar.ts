// Kuşbakışı takvim: bir günün rutinleri, dersleri, teslimleri, etkinlikleri ve zincir durumu.

import { useEffect, useState } from 'react';

import { dayKey } from '@/lib/date';
import { supabase } from '@/lib/supabase';
import { ruleDueOn } from '@/shared/day-plan';
import { eventOnDay, type EventSpan } from '@/shared/events';
import { blocksOn, classBlockId } from '@/shared/schedule';
import type { ChainDay, ChainStatus, ClassBlock, RecurringRule, Task } from '@/types/models';

export type PlanKind = 'routine' | 'class' | 'project' | 'shopping' | 'call' | 'event';
export interface PlanItem {
  key: string;
  kind: PlanKind;
  title: string;
  time?: string;
  /** Gelecekteki rutin: kuralı buradan düzenlenir */
  ruleId?: string;
  state: 'done' | 'pending' | 'missed';
}
export interface DayPlan {
  day: string;
  items: PlanItem[];
  /** Geçmiş günün zincir durumu; bugün ve gelecek için undefined */
  chain?: ChainStatus;
}

export interface CalendarEvent extends EventSpan {
  id: string;
  title: string;
}

export interface PlanSource {
  today: string;
  tasks: Task[];
  rules: RecurringRule[];
  blocks: ClassBlock[];
  chainDays: Record<string, ChainDay>;
  events: CalendarEvent[];
}

const kindOf = (category: Task['category'], isClass: boolean): PlanKind =>
  isClass ? 'class' : category === 'shopping' ? 'shopping' : category === 'call' ? 'call' : category === 'project' ? 'project' : 'routine';

export function dayPlan(day: string, s: PlanSource): DayPlan {
  const items: PlanItem[] = [];
  const record = day < s.today ? s.chainDays[day] : undefined;

  if (day < s.today) {
    for (const [list, state] of [
      [record?.snapshot.done ?? [], 'done'],
      [record?.snapshot.missed ?? [], 'missed'],
    ] as const) {
      for (const x of list) items.push({ key: x.id, kind: kindOf(x.category, false), title: x.title, state });
    }
  } else if (day === s.today) {
    for (const t of s.tasks) {
      if (t.planDate !== day || t.status === 'skipped') continue;
      items.push({
        key: t.id,
        kind: kindOf(t.category, classBlockId(t.sourceRef) !== null),
        title: t.title,
        time: t.dueTime,
        state: t.status === 'done' ? 'done' : 'pending',
      });
    }
  } else {
    for (const r of s.rules) {
      if (r.active && ruleDueOn(r, day))
        items.push({ key: r.id, kind: kindOf(r.category, false), title: r.title, time: r.dueTime, ruleId: r.id, state: 'pending' });
    }
    for (const b of blocksOn(s.blocks, day))
      items.push({ key: b.id, kind: 'class', title: b.code ? `${b.code} ${b.title}` : b.title, time: b.startTime, state: 'pending' });
  }

  // Teslim ve hedef tarihleri: her gün için.
  for (const t of s.tasks) {
    if (t.dueDate !== day || (t.category !== 'project' && t.category !== 'shopping')) continue;
    if (items.some((x) => x.key === t.id)) continue;
    const done = t.status === 'done';
    items.push({
      key: `due:${t.id}`,
      kind: t.category,
      title: t.category === 'project' ? `Teslim: ${t.title}` : `Alınacak: ${t.title}`,
      state: done ? 'done' : day < s.today ? 'missed' : 'pending',
    });
  }
  for (const e of s.events) {
    if (eventOnDay(e, day, dayKey))
      items.push({ key: `ev:${e.id}`, kind: 'event', title: e.title, time: e.all_day ? undefined : hhmm(e.starts_at), state: 'pending' });
  }
  items.sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'));
  return { day, items, chain: record?.status };
}

function hhmm(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Görünen aralığın takvim etkinlikleri (oturum açıksa; hata olursa takvim etkinliksiz çalışır). */
export function useCalendarEvents(from: string, to: string): CalendarEvent[] {
  const [state, setState] = useState<{ key: string; events: CalendarEvent[] }>({ key: '', events: [] });
  const key = `${from}/${to}`;
  useEffect(() => {
    if (!supabase) return;
    let live = true;
    void (async () => {
      const { data: auth } = await supabase.auth.getSession();
      if (!auth.session || !live) return;
      const { data } = await supabase
        .from('calendar_events')
        .select('id,title,starts_at,ends_at,all_day')
        .is('deleted_at', null)
        .gte('starts_at', `${from}T00:00:00Z`)
        .lt('starts_at', `${to}T23:59:59Z`)
        .order('starts_at', { ascending: true })
        .limit(300);
      if (live && data) setState({ key, events: data as CalendarEvent[] });
    })();
    return () => {
      live = false;
    };
  }, [from, to, key]);
  return state.key === key ? state.events : NONE;
}
const NONE: CalendarEvent[] = [];
