/// <reference types="node" />
// Zinciri Kırma — sabah kestirmesi (Vercel Node fonksiyonu): günün brifingi ve bugünün görevleri, sesli okunacak metinle.
//
// GET /api/morning   başlık: x-api-key: <kişiye özel anahtar, zk_…>   (Ayarlar → Kestirmeler'de üretilir; api/_keys.ts)
//   Yanıt (JSON): { date, streak, speech, brief, tasks, flow, special, classes, events }   →  Kestirmeler "speech" alanını okur.
//   Konuşma metni yalnızca tarih, günlük akış, güne özel işler ve brifingin haber bölümleridir (src/shared/summary.ts).
//   ?format=text  → yalnızca konuşma metni (düz metin): doğrudan "Metni Seslendir"e verilebilir.
//
// Veri doğrudan Supabase'den, istek anında okunur: uygulama bugün hiç açılmamış olsa bile brifing, devreden ve
// sabit görevler gelir; seri de kapanmamış günler uygulamadaki kuralla hesaplanarak söylenir.
//
// Vercel ortam değişkenleri: EXPO_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY
//   (geçiş dönemi: SIRI_SECRET_KEY + COACH_ALLOWED_EMAILS/SIRI_USER_EMAIL ile eski ortak anahtar da çalışır)

import type { IncomingMessage, ServerResponse } from 'node:http';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { parseRuleSchedule, type PlanRule, type PlanTask, projectToday } from '../src/shared/day-plan.js';
import { eventOnDay, type EventSpan } from '../src/shared/events.js';
import { blocksOn, classBlockId, classRef, type ScheduleBlock } from '../src/shared/schedule.js';
import { SIRI_TZ, zoneNow } from '../src/shared/siri.js';
import { type MorningItem, morningSpeech } from '../src/shared/summary.js';
import { keyUser, SiriError } from './_keys.js';
import { chainStreak, type ChainRow, dayStatuses } from './_streak.js';

type Req = IncomingMessage & { query?: Record<string, string | string[]> };

interface TaskRow {
  title: string;
  category: string;
  face: string | null;
  status: string;
  priority: PlanTask['priority'];
  energy_required: PlanTask['energyRequired'];
  plan_date: string | null;
  due_time: string | null;
  is_minimum: boolean;
  rule_id: string | null;
  source_ref: string | null;
}
interface RuleRow {
  id: string;
  title: string;
  face: string | null;
  interval_days: number;
  anchor_date: string;
  schedule?: unknown;
  active: boolean;
  due_time: string | null;
}
type EventRow = EventSpan & { title: string };

const hhmm = (t: string | null) => t?.slice(0, 5) ?? null;
const byTime = (a: MorningItem, b: MorningItem) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99');

async function readDay(sb: SupabaseClient, userId: string) {
  const { data: prof, error: profErr } = await sb.from('profiles').select('timezone,settings').eq('id', userId).maybeSingle();
  if (profErr) throw new Error(profErr.message);
  const tz = (prof?.timezone as string | undefined) || SIRI_TZ;
  const now = zoneNow(new Date(), tz);
  const today = now.date;
  const prev = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const past = new Date(Date.parse(`${today}T00:00:00Z`) - 15 * 86_400_000).toISOString().slice(0, 10);
  const next2 = new Date(Date.parse(`${today}T00:00:00Z`) + 2 * 86_400_000).toISOString().slice(0, 10);

  const [tasksQ, rulesQ, briefQ, eventsQ, blocksQ, chainQ] = await Promise.all([
    // Son 15 gün + bekleyen her şey: devir, sabit görev ve kapanmamış günlerin seri hesabı için.
    sb
      .from('tasks')
      .select('title,category,face,status,priority,energy_required,plan_date,due_time,is_minimum,rule_id,source_ref')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .or(`plan_date.gte.${past},status.eq.pending`)
      .limit(1000),
    sb
      .from('recurring_rules')
      .select('id,title,face,interval_days,anchor_date,schedule,active,due_time')
      .eq('user_id', userId)
      .eq('active', true)
      .is('deleted_at', null),
    // En son brifing: alarm brifing yazılmadan çalarsa dünkünün haberleri okunur.
    sb.from('briefs').select('day,headline,body').eq('user_id', userId).in('day', [prev, today]).order('day', { ascending: false }).limit(1),
    // Kaba aralık; kesin gün eşlemesi aşağıda eventOnDay ile.
    sb
      .from('calendar_events')
      .select('title,starts_at,ends_at,all_day')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .lt('starts_at', `${next2}T00:00:00Z`)
      .or(`ends_at.gt."${prev}T00:00:00Z",and(ends_at.is.null,starts_at.gte."${prev}T00:00:00Z")`)
      .order('starts_at', { ascending: true }),
    sb.from('weekly_blocks').select('*').eq('user_id', userId).eq('kind', 'class').is('deleted_at', null),
    sb
      .from('chain_days')
      .select('day,status,earned_points,target_points')
      .eq('user_id', userId)
      .lte('day', today)
      .order('day', { ascending: false })
      .limit(1000),
  ]);
  const err = tasksQ.error ?? rulesQ.error ?? briefQ.error ?? eventsQ.error ?? blocksQ.error ?? chainQ.error;
  if (err) throw new Error(err.message);

  const rows = (tasksQ.data ?? []) as TaskRow[];
  const tasks = rows.map((row) => ({
    category: row.category,
    status: row.status,
    priority: row.priority,
    energyRequired: row.energy_required,
    planDate: row.plan_date,
    isMinimum: row.is_minimum,
    ruleId: row.rule_id,
    sourceRef: row.source_ref,
    row,
  }));
  const rules = ((rulesQ.data ?? []) as RuleRow[]).map((row): PlanRule & { row: RuleRow } => ({
    id: row.id,
    intervalDays: row.interval_days,
    anchorDate: row.anchor_date,
    schedule: parseRuleSchedule(row.schedule),
    active: row.active,
    row,
  }));

  // Uygulama bugün açılmamış olsa bile: bugüne planlı + devreden + henüz kopyası oluşmamış sabit görevler.
  const p = projectToday(tasks, rules, today);
  // Halkanın yüzü: ön = günlük akış, arka = güne özel.
  const pending = [...p.planned.filter((t) => t.status === 'pending' && !classBlockId(t.sourceRef)), ...p.carried]
    .map((t) => ({ title: t.row.title, time: hhmm(t.row.due_time), back: t.row.face === 'back' }))
    .concat(p.upcomingRules.map(({ rule }) => ({ title: rule.row.title, time: hhmm(rule.row.due_time), back: rule.row.face === 'back' })))
    .sort(byTime);
  const plain = ({ title, time }: MorningItem): MorningItem => ({ title, time });
  const todo = pending.map(plain);
  const flow = pending.filter((t) => !t.back).map(plain);
  const special = pending.filter((t) => t.back).map(plain);

  const blocks = ((blocksQ.data ?? []) as Record<string, string | number | null>[]).map(
    (b): ScheduleBlock => ({
      id: b.id as string,
      weekday: b.weekday as number,
      startTime: (b.start_time as string).slice(0, 5),
      endTime: (b.end_time as string).slice(0, 5),
      title: (b.label as string | null) ?? 'Ders',
      validFrom: b.valid_from as string,
      validUntil: (b.valid_until as string | null) ?? undefined,
    }),
  );
  // "Ders yok" işaretlenen dersler okunmaz.
  const classes = blocksOn(blocks, today)
    .filter((b) => !rows.some((t) => t.plan_date === today && t.source_ref === classRef(b.id) && t.status === 'skipped'))
    .map((b) => ({ title: b.title, time: b.startTime }))
    .sort(byTime);

  const events = ((eventsQ.data ?? []) as EventRow[])
    .filter((e) => eventOnDay(e, today, (at) => zoneNow(at, tz).date))
    .map((e) => ({ title: e.title, time: e.all_day ? null : zoneNow(new Date(e.starts_at), tz).time }))
    .sort(byTime);

  // Seri: sabah gün henüz bitmediği için dünden geriye sayılır (uygulamadaki kural; esneme günü seriyi bitirmez).
  const chainRows = (chainQ.data ?? []) as ChainRow[];
  const statuses = dayStatuses(chainRows, tasks, today, today);
  const streak = chainStreak(chainRows, (d) => statuses.get(d), today, 'in_progress', prof?.settings);

  const b = ((briefQ.data ?? []) as { day: string; headline: string; body: string }[])[0];
  const brief = b ? { day: b.day, headline: b.headline, body: b.body } : null;
  return {
    date: today,
    streak,
    speech: morningSpeech({ date: today, weekday: now.weekday, brief, flow, special }),
    brief,
    tasks: todo,
    flow,
    special,
    classes,
    events,
  };
}

export default async function handler(req: Req, res: ServerResponse) {
  const asText = new URL(req.url ?? '/', 'http://x').searchParams.get('format') === 'text';
  const send = (status: number, body: { error: string } | Awaited<ReturnType<typeof readDay>>) => {
    res.setHeader('Cache-Control', 'no-store');
    if (asText) {
      res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('speech' in body ? body.speech : body.error);
    } else {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    }
  };
  if (req.method !== 'GET' && req.method !== 'POST') return send(405, { error: 'Yalnızca GET ya da POST.' });

  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const dbKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !dbKey) return send(503, { error: 'Sabah kestirmesi henüz kurulmadı (Vercel ortam değişkenleri eksik).' });

  try {
    const sb = createClient(url, dbKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const owner = await keyUser(sb, req);
    if (!owner) return send(401, { error: 'Anahtar geçersiz. Uygulamada Ayarlar → Kestirmeler’den yeni anahtar üret.' });
    return send(200, await readDay(sb, owner.userId));
  } catch (e) {
    console.error('morning:', e instanceof Error ? `${e.name}: ${e.message.slice(0, 300)}` : 'bilinmeyen hata');
    return send(e instanceof SiriError ? e.status : 502, { error: e instanceof SiriError ? e.message : 'Bugünün planı okunamadı. Tekrar dene.' });
  }
}
