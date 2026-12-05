/// <reference types="node" />
// Zinciri Kırma — Claude için dar kapsamlı MCP uç noktası (Vercel Node fonksiyonu).
//
// Yalnızca üç araç sunar; başka hiçbir tabloya dokunamaz:
//   1. bugunu_oku              → bugünün görevleri, zincir geçmişi, takvim etkinlikleri (salt okuma)
//   2. takvim_etkinlikleri_yaz → Google Takvim etkinliklerini calendar_events'e upsert (source = 'google')
//   3. brifing_yaz             → günün brifingini briefs tablosuna upsert
//
// Kimlik doğrulama: ingest_keys tablosundaki bir anahtar (zk_…). Anahtarın kendisi saklanmaz,
// yalnızca SHA-256 özeti. Anahtar ?key=… ile ya da "Authorization: Bearer …" başlığıyla gelir.
// Sunucu, Supabase'e secret anahtarla bağlanır ama her sorguyu anahtarın sahibinin user_id'si ile
// sınırlar — RLS'nin yaptığını burada elle yapar.
//
// Vercel ortam değişkenleri:
//   EXPO_PUBLIC_SUPABASE_URL  (zaten var)
//   SUPABASE_SECRET_KEY       (Supabase > Project Settings > API > secret / service_role — YENİ, gizli)

import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

// eslint-disable-next-line import/no-unresolved -- paket alt yolları "exports" ile tanımlı
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
// eslint-disable-next-line import/no-unresolved
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

// Uygulamayla aynı kurallar (devir, sabit görev, seri). ".js" uzantısı Vercel'in ESM çıktısı için gerekli.
import {
  addDays,
  closingStatus,
  computeDay,
  flexStatus,
  parseRuleSchedule,
  type PlanRule,
  type PlanTask,
  projectToday,
  ruleDueOn,
} from '../src/shared/day-plan.js';
import { eventOnDay, type EventSpan } from '../src/shared/events.js';
import { chainStreak } from './_streak.js';
import { blocksOn, classBlockId, classRef, type ScheduleBlock } from '../src/shared/schedule.js';

type Req = IncomingMessage & { body?: unknown; query?: Record<string, string | string[]> };

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD biçiminde olmalı');

function db(): SupabaseClient {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Sunucu yapılandırılmadı (SUPABASE_SECRET_KEY eksik).');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function readKey(req: Req): string | null {
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) return auth.slice(7).trim();
  const q = req.query?.key;
  if (typeof q === 'string') return q;
  const u = new URL(req.url ?? '/', 'http://x');
  return u.searchParams.get('key');
}

async function resolveUser(sb: SupabaseClient, key: string): Promise<string | null> {
  if (!/^zk_[A-Za-z0-9_-]{20,}$/.test(key)) return null;
  const hash = createHash('sha256').update(key).digest('hex');
  const { data, error } = await sb
    .from('ingest_keys')
    .select('id,user_id')
    .eq('key_hash', hash)
    .is('revoked_at', null)
    .maybeSingle();
  if (error || !data) return null;
  await sb.from('ingest_keys').update({ last_used_at: new Date().toISOString() }).eq('id', data.id);
  return data.user_id as string;
}

/** Bir anın, verilen saat dilimindeki tarihi (YYYY-MM-DD). */
function dayIn(tz: string, at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

// ── Satır → ortak kural tipleri ─────────────────────────────────────────────
interface TaskRow {
  id: string;
  title: string;
  category: string;
  face: string;
  status: string;
  priority: PlanTask['priority'];
  energy_required: PlanTask['energyRequired'];
  plan_date: string | null;
  due_date: string | null;
  due_time: string | null;
  est_minutes: number | null;
  progress: number | null;
  is_minimum: boolean;
  rule_id: string | null;
  source_ref: string | null;
}
type ServerTask = PlanTask & { row: TaskRow };

interface RuleRow {
  id: string;
  title: string;
  category: string;
  face: string;
  interval_days: number;
  anchor_date: string;
  schedule?: unknown;
  active: boolean;
  priority: string;
  due_time: string | null;
  est_minutes: number | null;
  is_minimum: boolean;
}
type ServerRule = PlanRule & { row: RuleRow };

const toTask = (row: TaskRow): ServerTask => ({
  category: row.category,
  status: row.status,
  priority: row.priority,
  energyRequired: row.energy_required,
  planDate: row.plan_date,
  isMinimum: row.is_minimum,
  ruleId: row.rule_id,
  sourceRef: row.source_ref,
  row,
});

const toRule = (row: RuleRow): ServerRule => ({
  id: row.id,
  intervalDays: row.interval_days,
  anchorDate: row.anchor_date,
  schedule: parseRuleSchedule(row.schedule),
  active: row.active,
  row,
});

const hhmm = (t: string | null) => t?.slice(0, 5) ?? null;

function taskOut(t: ServerTask, devreden: boolean) {
  const r = t.row;
  return {
    id: r.id,
    baslik: r.title,
    kategori: r.category,
    yuz: r.face,
    durum: r.status,
    oncelik: r.priority,
    saat: hhmm(r.due_time),
    tahmini_dk: r.est_minutes,
    kritik: r.is_minimum,
    sabit: !!r.rule_id,
    devreden,
  };
}

function ruleOut({ row: r }: ServerRule) {
  return {
    id: null,
    baslik: r.title,
    kategori: r.category,
    yuz: r.face,
    durum: 'pending',
    oncelik: r.priority,
    saat: hhmm(r.due_time),
    tahmini_dk: r.est_minutes,
    kritik: r.is_minimum,
    sabit: true,
    devreden: false,
  };
}

const ok = (payload: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 1) }] });
const fail = (msg: string) => ({ content: [{ type: 'text' as const, text: msg }], isError: true });

function buildServer(sb: SupabaseClient, userId: string): McpServer {
  const server = new McpServer({ name: 'zinciri-kirma', version: '1.0.0' });

  server.registerTool(
    'bugunu_oku',
    {
      title: 'Bugünü oku',
      description:
        'Zinciri Kırma: verilen günün (varsayılan: bugün) planını döndürür — uygulama o gün hiç açılmamış olsa bile ' +
        'devreden ve sabit görevler dahildir. O günün dersleri ayrıca listelenir. Ayrıca gecikmiş, bugünkü ve önümüzdeki 7 günün teslimlerini, son 14 günün ' +
        'zincir durumunu, seriyi ve o günün takvim etkinliklerini verir. Salt okumadır.',
      inputSchema: { tarih: DATE.optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ tarih }) => {
      const { data: prof, error: profErr } = await sb
        .from('profiles')
        .select('timezone,display_name,settings')
        .eq('id', userId)
        .maybeSingle();
      if (profErr) return fail(`Veri okunamadı: ${profErr.message}`);
      const tz = (prof?.timezone as string) || 'Europe/Istanbul';
      const today = dayIn(tz, new Date());
      const day = tarih ?? today;
      const week = addDays(day, 7);

      const [tasksQ, rulesQ, chainQ, eventsQ, blocksQ] = await Promise.all([
        // Son 15 gün + bekleyen her şey: plan, devir, sabit görev ve teslim hesabının tamamı buradan.
        sb
          .from('tasks')
          .select(
            'id,title,category,face,status,priority,energy_required,plan_date,due_date,due_time,est_minutes,progress,is_minimum,rule_id,source_ref',
          )
          .eq('user_id', userId)
          .is('deleted_at', null)
          .or(`plan_date.gte.${addDays(day < today ? day : today, -15)},status.eq.pending`)
          .order('plan_date', { ascending: false, nullsFirst: false })
          .limit(1000),
        sb
          .from('recurring_rules')
          .select('id,title,category,face,interval_days,anchor_date,schedule,active,priority,due_time,est_minutes,is_minimum')
          .eq('user_id', userId)
          .eq('active', true)
          .is('deleted_at', null),
        sb
          .from('chain_days')
          .select('day,status,earned_points,target_points,snapshot')
          .eq('user_id', userId)
          .lte('day', day)
          .order('day', { ascending: false })
          .limit(1000),
        // Kaba aralık; kesin gün eşlemesi aşağıda eventOnDay ile.
        sb
          .from('calendar_events')
          .select('title,starts_at,ends_at,all_day,location,source')
          .eq('user_id', userId)
          .is('deleted_at', null)
          .lt('starts_at', `${addDays(day, 2)}T00:00:00Z`)
          .or(
            `ends_at.gt."${addDays(day, -1)}T00:00:00Z",and(ends_at.is.null,starts_at.gte."${addDays(day, -1)}T00:00:00Z")`,
          )
          .order('starts_at', { ascending: true }),
        sb.from('weekly_blocks').select('*').eq('user_id', userId).eq('kind', 'class').is('deleted_at', null),
      ]);
      const err = tasksQ.error ?? rulesQ.error ?? chainQ.error ?? eventsQ.error ?? blocksQ.error;
      if (err) return fail(`Veri okunamadı: ${err.message}`);

      const tasks = (tasksQ.data as TaskRow[]).map(toTask);
      const rules = (rulesQ.data as RuleRow[]).map(toRule);
      const byTime = (a: { saat: string | null }, b: { saat: string | null }) =>
        (a.saat ?? '99:99').localeCompare(b.saat ?? '99:99');

      // Plan: bugün için uygulama henüz açılmamış olsa bile devir ve sabit görevler dahil.
      let plan: ReturnType<typeof taskOut | typeof ruleOut>[];
      if (day === today) {
        const p = projectToday(tasks, rules, today);
        plan = [
          ...p.planned.filter((t) => !classBlockId(t.sourceRef)).map((t) => taskOut(t, false)),
          ...p.carried.map((t) => taskOut(t, true)),
          ...p.upcomingRules.map(({ rule }) => ruleOut(rule)),
        ];
      } else {
        const onDay = tasks.filter(
          (t) => t.planDate === day && !classBlockId(t.sourceRef) && (day < today || t.status !== 'skipped'),
        );
        const due =
          day > today
            ? rules.filter((r) => ruleDueOn(r, day) && !onDay.some((t) => t.ruleId === r.id))
            : [];
        plan = [...onDay.map((t) => taskOut(t, false)), ...due.map(ruleOut)];
      }
      plan.sort(byTime);

      // Dersler ayrı listelenir (plan içinde tekrarlanmaz).
      const blocks = (blocksQ.data as Record<string, string | number | null>[]).map(
        (b): ScheduleBlock => ({
          id: b.id as string,
          weekday: b.weekday as number,
          startTime: (b.start_time as string).slice(0, 5),
          endTime: (b.end_time as string).slice(0, 5),
          title: (b.label as string | null) ?? 'Ders',
          code: (b.code as string | null) ?? undefined,
          room: (b.room as string | null) ?? undefined,
          teacher: (b.teacher as string | null) ?? undefined,
          validFrom: b.valid_from as string,
          validUntil: (b.valid_until as string | null) ?? undefined,
        }),
      );
      const dersler = blocksOn(blocks, day).map((b) => {
        const status = tasks.find((t) => t.planDate === day && t.sourceRef === classRef(b.id))?.status;
        return {
          ders: b.title,
          kod: b.code ?? null,
          saat: `${b.startTime}-${b.endTime}`,
          salon: b.room ?? null,
          dersi_veren: b.teacher ?? null,
          durum:
            status === 'done' ? 'katıldı' : status === 'skipped' ? 'ders yok' : day < today ? 'katılmadı' : 'bekliyor',
        };
      });

      // Teslimler: gecikmiş / bugün / önümüzdeki 7 gün.
      const teslim = (tasksQ.data as TaskRow[])
        .filter((r) => r.status === 'pending' && r.due_date && r.due_date <= week)
        .sort((a, b) => a.due_date!.localeCompare(b.due_date!))
        .map((r) => ({
          id: r.id,
          baslik: r.title,
          kategori: r.category,
          tarih: r.due_date!,
          saat: hhmm(r.due_time),
          ilerleme: r.progress,
        }));

      // Zincir: kapanmış günler + (uygulama açılmadığı için) henüz kapanmamış günlerin hesaplanmış durumu.
      const closed = new Map((chainQ.data ?? []).map((c) => [c.day as string, c]));
      const statusByDay = new Map<string, string>([...closed].map(([k, c]) => [k, c.status as string]));
      const lastClosed = (chainQ.data ?? []).find((c) => (c.day as string) < day)?.day as string | undefined;
      for (let d = addDays(day, -14); d < day && d < today; d = addDays(d, 1)) {
        if (statusByDay.has(d) || (lastClosed && d < lastClosed)) continue;
        const dayTasks = tasks.filter((t) => t.planDate === d);
        if (dayTasks.length) {
          const p = computeDay(dayTasks, false);
          statusByDay.set(d, flexStatus(closingStatus(p), p.targetPoints, d, (x) => statusByDay.get(x)));
        }
        else if (lastClosed) statusByDay.set(d, 'broken');
      }
      const todays = tasks.filter((t) => t.planDate === day);
      const open = plan.some((p) => p.durum === 'pending') || dersler.some((d) => d.durum === 'bekliyor');
      const dayStatus = closed.get(day)?.status ?? (open ? 'in_progress' : computeDay(todays, false).status);

      const zincir: { gun: string; durum: string; puan: number | null; hedef: number | null; kapandi: boolean }[] = [];
      for (let i = 1; i <= 14; i++) {
        const d = addDays(day, -i);
        const s = statusByDay.get(d);
        if (!s) continue;
        const c = closed.get(d);
        zincir.push({
          gun: d,
          durum: s,
          puan: (c?.earned_points as number) ?? null,
          hedef: (c?.target_points as number) ?? null,
          kapandi: !!c,
        });
      }

      return ok({
        tarih: day,
        saat_dilimi: tz,
        seri_gun: chainStreak(chainQ.data ?? [], (d) => statusByDay.get(d), day, dayStatus as string, prof?.settings),
        gun_durumu: dayStatus,
        dersler,
        planli_gorevler: plan,
        gecikmis_teslimler: teslim.filter((x) => x.tarih < day),
        bugun_teslim: teslim.filter((x) => x.tarih === day),
        yaklasan_teslimler: teslim.filter((x) => x.tarih > day),
        zincir_son_14_gun: zincir,
        ...(day < today && closed.get(day) ? { gun_ozeti: closed.get(day)!.snapshot } : {}),
        takvim: (eventsQ.data as (EventSpan & { title: string; location: string | null; source: string })[]).filter((e) =>
          eventOnDay(e, day, (at) => dayIn(tz, at)),
        ),
      });
    },
  );

  server.registerTool(
    'takvim_etkinlikleri_yaz',
    {
      title: 'Takvim etkinliklerini yaz',
      description:
        "Google Takvim'den okunan etkinlikleri Zinciri Kırma'nın calendar_events tablosuna yazar. " +
        'Aynı external_id (Google etkinlik kimliği) tekrar gelirse kayıt güncellenir, çift kayıt oluşmaz. ' +
        'aralik verilirse o aralıktaki TÜM etkinlikler gönderilmiş sayılır: listede olmayan eski Google kayıtları ' +
        '(iptal edilen / taşınan) uygulamadan kaldırılır. Eksik liste gönderilecekse aralik verme.',
      inputSchema: {
        aralik: z
          .object({
            baslangic: z.string().datetime({ offset: true }),
            bitis: z.string().datetime({ offset: true }),
          })
          .optional(),
        etkinlikler: z
          .array(
            z.object({
              external_id: z.string().min(1).max(256),
              title: z.string().min(1).max(300),
              starts_at: z.string().datetime({ offset: true }),
              ends_at: z.string().datetime({ offset: true }).optional(),
              all_day: z.boolean().optional(),
              location: z.string().max(300).optional(),
            }),
          )
          .max(100),
      },
      annotations: { idempotentHint: true, destructiveHint: false },
    },
    async ({ etkinlikler, aralik }) => {
      if (!etkinlikler.length && !aralik) return fail('Etkinlik listesi boş; temizlik için aralik gerekli.');
      if (aralik && Date.parse(aralik.bitis) <= Date.parse(aralik.baslangic)) return fail('aralik geçersiz: bitiş başlangıçtan önce.');
      const now = new Date().toISOString();
      const rows = etkinlikler.map((e) => ({
        user_id: userId,
        source: 'google',
        external_id: e.external_id,
        title: e.title,
        starts_at: e.starts_at,
        ends_at: e.ends_at ?? null,
        all_day: e.all_day ?? false,
        location: e.location ?? null,
        kind: 'event',
        updated_at: now,
        deleted_at: null,
      }));
      if (rows.length) {
        const { error } = await sb.from('calendar_events').upsert(rows, { onConflict: 'user_id,source,external_id' });
        if (error) return fail(`Etkinlikler yazılamadı: ${error.message}`);
      }

      // Google'da artık olmayan etkinlikleri işaretleyerek kaldır (yalnızca source = 'google', yalnızca aralıkta).
      let kaldirilan = 0;
      if (aralik) {
        const { data: existing, error: readErr } = await sb
          .from('calendar_events')
          .select('id,external_id')
          .eq('user_id', userId)
          .eq('source', 'google')
          .is('deleted_at', null)
          .gte('starts_at', aralik.baslangic)
          .lt('starts_at', aralik.bitis);
        if (readErr) return fail(`Etkinlikler yazıldı ama eskiler okunamadı: ${readErr.message}`);
        const keep = new Set(etkinlikler.map((e) => e.external_id));
        const stale = (existing ?? []).filter((e) => !keep.has(e.external_id as string)).map((e) => e.id as string);
        if (stale.length) {
          const { error: delErr } = await sb
            .from('calendar_events')
            .update({ deleted_at: now, updated_at: now })
            .eq('user_id', userId)
            .in('id', stale);
          if (delErr) return fail(`Etkinlikler yazıldı ama eskiler kaldırılamadı: ${delErr.message}`);
          kaldirilan = stale.length;
        }
      }
      return ok({ yazilan: rows.length, kaldirilan });
    },
  );

  server.registerTool(
    'brifing_yaz',
    {
      title: 'Brifing yaz',
      description:
        "Günün sabah brifingini Zinciri Kırma'ya yazar; uygulamanın ana ekranında kart olarak görünür. " +
        'Aynı gün için tekrar çağrılırsa üzerine yazar.',
      inputSchema: {
        tarih: DATE,
        baslik: z.string().min(1).max(200),
        ozet: z.string().min(1).max(4000),
      },
      annotations: { idempotentHint: true, destructiveHint: false },
    },
    async ({ tarih, baslik, ozet }) => {
      const { error } = await sb
        .from('briefs')
        .upsert(
          { user_id: userId, day: tarih, headline: baslik, body: ozet, updated_at: new Date().toISOString() },
          { onConflict: 'user_id,day' },
        );
      if (error) return fail(`Brifing yazılamadı: ${error.message}`);
      return ok({ yazildi: tarih });
    },
  );

  return server;
}

export default async function handler(req: Req, res: ServerResponse) {
  // Yanıtlar kişisel veri içerir ve anahtar adreste olabilir: ara belleğe alınmasın, yönlendiren adres sızmasın.
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.method !== 'POST') {
    // Durumsuz mod: SSE akışı ve oturum silme yok.
    res.writeHead(405, { 'Content-Type': 'application/json', Allow: 'POST' });
    res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: 'Yalnızca POST.' }, id: null }));
    return;
  }

  let sb: SupabaseClient;
  try {
    sb = db();
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: (e as Error).message }));
    return;
  }

  const key = readKey(req);
  const userId = key ? await resolveUser(sb, key) : null;
  if (!userId) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32001, message: 'Geçersiz anahtar.' }, id: null }));
    return;
  }

  const server = buildServer(sb, userId);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}
