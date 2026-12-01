// Görev, rutin, proje, ders ve etkinliklerden .ics dosyası: kayıt → takvim olayı → tek dokunuşla indirme.

import { Platform } from 'react-native';

import type { CalendarEvent, PlanItem } from '@/lib/calendar';
import { classHours } from '@/lib/classes';
import { addDays, dayKey, formatLongDate, formatTime } from '@/lib/date';
import { tagOf } from '@/lib/game-state';
import { ruleDueOn } from '@/shared/day-plan';
import { TAG_LABEL } from '@/shared/figures';
import { buildICSContent, icsFileName, type IcsEvent, rruleOf, weeklyUntil } from '@/shared/ics';
import { type ClassBlock, CURRENCY_SYMBOL, type RecurringRule, type Task } from '@/types/models';

const KIND: Record<Task['category'], string> = { todo: 'Rutin', project: 'Proje', shopping: 'Alınacak', call: 'Aranacak' };
const text = (rows: (string | number | false | null | undefined)[]) => rows.filter(Boolean).join('\n') || undefined;
const interestLine = (title: string) => {
  const tag = tagOf(title);
  return tag && `İlgi alanı: ${TAG_LABEL[tag]}`;
};

type TaskLike = Pick<Task, 'id' | 'title' | 'category'> & Partial<Pick<Task, 'dueDate' | 'dueTime' | 'planDate' | 'estMinutes' | 'effortMinutes' | 'notes' | 'price' | 'currency' | 'quantity' | 'contactPhone'>>;

/** Teslim/hedef tarihi varsa o gün, yoksa planlandığı gün. Tarihi olmayan görev aktarılmaz. */
export function taskEvent(t: TaskLike): IcsEvent | null {
  const due = t.category === 'project' || t.category === 'shopping' ? t.dueDate : undefined;
  const day = due ?? t.planDate ?? undefined;
  if (!day || !t.title.trim()) return null;
  return {
    id: `${due ? 'teslim' : 'gorev'}-${t.id}`,
    title: t.category === 'project' ? `Teslim: ${t.title}` : t.category === 'shopping' ? `Alınacak: ${t.title}` : t.title,
    day,
    time: t.dueTime,
    minutes: t.estMinutes,
    description: text([
      KIND[t.category],
      interestLine(t.title),
      t.effortMinutes && `Tahmini efor: ${+(t.effortMinutes / 60).toFixed(1)} saat`,
      t.quantity && `Miktar: ${t.quantity}`,
      t.price !== undefined && `Tahmini tutar: ${t.price.toLocaleString('tr-TR')} ${CURRENCY_SYMBOL[t.currency ?? 'TRY']}`,
      t.contactPhone && `Telefon: ${t.contactPhone}`,
      t.notes && `\n${t.notes}`,
    ]),
  };
}

/** Rutin: sıradaki gününden başlayan tekrarlı kayıt (seçili tarihler tek tek). */
export function ruleEvents(r: RecurringRule, today: string): IcsEvent[] {
  const base = { title: r.title, time: r.dueTime, minutes: r.estMinutes, description: text(['Rutin', interestLine(r.title), r.contactPhone && `Telefon: ${r.contactPhone}`]) };
  if (r.schedule?.kind === 'dates') return r.schedule.dates.filter((d) => d >= today).map((d) => ({ ...base, id: `rutin-${r.id}-${d}`, day: d }));
  const rrule = rruleOf(r);
  for (let i = 0; i < 400; i++) {
    const day = addDays(today, i);
    if (ruleDueOn(r, day)) return [{ ...base, id: `rutin-${r.id}`, day, rrule: rrule ?? undefined }];
  }
  return [];
}

export function classEvent(b: ClassBlock, day: string): IcsEvent {
  const min = (x: string) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3));
  return {
    id: `ders-${b.id}`,
    title: b.code ? `${b.code} ${b.title}` : b.title,
    day,
    time: b.startTime,
    minutes: min(b.endTime) - min(b.startTime),
    location: b.room,
    description: text(['Ders', classHours(b), b.teacher]),
    rrule: weeklyUntil(b.weekday, b.validUntil),
  };
}

export function calendarEvent(e: CalendarEvent): IcsEvent {
  const start = new Date(e.starts_at);
  const end = e.ends_at ? new Date(e.ends_at) : null;
  const day = dayKey(start);
  return e.all_day
    ? { id: `etkinlik-${e.id}`, title: e.title, day, endDay: end ? dayKey(new Date(end.getTime() - 60_000)) : undefined }
    : { id: `etkinlik-${e.id}`, title: e.title, day, time: formatTime(start), minutes: end ? (end.getTime() - start.getTime()) / 60_000 : undefined };
}

/** Takvim ekranındaki satırın olayı */
export function itemEvents(item: PlanItem, day: string, s: { tasks: Task[]; rules: RecurringRule[]; blocks: ClassBlock[]; events: CalendarEvent[]; today: string }): IcsEvent[] {
  if (item.key.startsWith('ev:')) return s.events.filter((e) => `ev:${e.id}` === item.key).map(calendarEvent);
  const task = s.tasks.find((t) => t.id === item.key || `due:${t.id}` === item.key);
  if (task) return [taskEvent(item.key.startsWith('due:') ? { ...task, planDate: null } : { ...task, dueDate: undefined, planDate: day })].filter((x) => x !== null);
  const rule = s.rules.find((r) => r.id === item.key);
  if (rule) return ruleEvents(rule, s.today);
  const block = s.blocks.find((b) => b.id === item.key);
  if (block) return [classEvent(block, day)];
  return [{ id: `gun-${item.key}`, title: item.title, day, time: item.time }];
}

const IOS = Platform.OS === 'web' && typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

export type IcsResult = 'ok' | 'empty' | 'failed';

/** Tek dokunuşla .ics. iPhone ana ekran uygulamasında paylaşım sayfası, diğerlerinde doğrudan indirme. */
export async function downloadICSFile(name: string, events: readonly IcsEvent[]): Promise<IcsResult> {
  if (!events.length) return 'empty';
  if (Platform.OS !== 'web' || typeof document === 'undefined') return 'failed';
  try {
    const now = new Date();
    const content = buildICSContent(events, { now, tz: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'Europe/Istanbul', offsetMin: -now.getTimezoneOffset() });
    const type = 'text/calendar;charset=utf-8';
    const fileName = icsFileName(name);
    const standalone = IOS && (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone && typeof navigator.canShare === 'function') {
      const file = new File([content], fileName, { type });
      if (navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: name });
          return 'ok';
        } catch (e) {
          if (e instanceof Error && e.name === 'AbortError') return 'ok'; // kullanıcı vazgeçti
        }
      }
    }
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return 'ok';
  } catch {
    return 'failed';
  }
}

export const dayFileName = (day: string) => `Zinciri Kırma ${formatLongDate(day)}`;
