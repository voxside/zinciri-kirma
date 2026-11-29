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

/** Kullanıcının saat dilimine göre bugünün tarihi (YYYY-MM-DD). */
function todayIn(tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(),
  );
}

/** Verilen saat dilimindeki günün başlangıcı (UTC ISO). */
function localMidnightUtc(day: string, tz: string): string {
  const guess = new Date(`${day}T00:00:00Z`);
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(guess)
      .map((x) => [x.type, x.value]),
  );
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return new Date(guess.getTime() - (asUtc - guess.getTime())).toISOString();
}

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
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
        'Zinciri Kırma: verilen günün (varsayılan: bugün) planlı görevlerini, önümüzdeki 7 günün teslim tarihlerini, ' +
        'son 14 günün zincir durumunu ve o günün takvim etkinliklerini döndürür. Salt okumadır.',
      inputSchema: { tarih: DATE.optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ tarih }) => {
      const { data: prof } = await sb.from('profiles').select('timezone,display_name').eq('id', userId).maybeSingle();
      const tz = (prof?.timezone as string) || 'Europe/Istanbul';
      const day = tarih ?? todayIn(tz);
      const week = addDays(day, 7);

      const [planned, upcoming, chain, events] = await Promise.all([
        sb
          .from('tasks')
          .select('id,title,category,face,status,priority,due_time,est_minutes,is_minimum,rule_id')
          .eq('user_id', userId)
          .eq('plan_date', day)
          .is('deleted_at', null)
          .is('hidden_at', null)
          .order('due_time', { ascending: true, nullsFirst: false }),
        sb
          .from('tasks')
          .select('id,title,category,due_date,due_time,progress')
          .eq('user_id', userId)
          .eq('status', 'pending')
          .gt('due_date', day)
          .lte('due_date', week)
          .is('deleted_at', null)
          .order('due_date', { ascending: true })
          .limit(20),
        sb
          .from('chain_days')
          .select('day,status,earned_points,target_points,progress')
          .eq('user_id', userId)
          .lt('day', day)
          .gte('day', addDays(day, -14))
          .order('day', { ascending: false }),
        sb
          .from('calendar_events')
          .select('title,starts_at,ends_at,all_day,location,source')
          .eq('user_id', userId)
          .is('deleted_at', null)
          .gte('starts_at', localMidnightUtc(day, tz))
          .lt('starts_at', localMidnightUtc(addDays(day, 1), tz))
          .order('starts_at', { ascending: true }),
      ]);
      const err = planned.error ?? upcoming.error ?? chain.error ?? events.error;
      if (err) return fail(`Veri okunamadı: ${err.message}`);

      // Basit seri: dünden geriye, zinciri kırmayan günler (dolu / kurtarıldı / donduruldu).
      let seri = 0;
      for (const c of chain.data ?? []) {
        if (['full', 'saved', 'frozen'].includes(c.status as string)) seri++;
        else break;
      }

      return ok({
        tarih: day,
        saat_dilimi: tz,
        seri_gun: seri,
        planli_gorevler: planned.data,
        yaklasan_teslimler: upcoming.data,
        zincir_son_14_gun: chain.data,
        takvim: events.data,
      });
    },
  );

  server.registerTool(
    'takvim_etkinlikleri_yaz',
    {
      title: 'Takvim etkinliklerini yaz',
      description:
        "Google Takvim'den okunan etkinlikleri Zinciri Kırma'nın calendar_events tablosuna yazar. " +
        'Aynı external_id (Google etkinlik kimliği) tekrar gelirse kayıt güncellenir, çift kayıt oluşmaz.',
      inputSchema: {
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
          .min(1)
          .max(100),
      },
      annotations: { idempotentHint: true, destructiveHint: false },
    },
    async ({ etkinlikler }) => {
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
      const { error } = await sb.from('calendar_events').upsert(rows, { onConflict: 'user_id,source,external_id' });
      if (error) return fail(`Etkinlikler yazılamadı: ${error.message}`);
      return ok({ yazilan: rows.length });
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
