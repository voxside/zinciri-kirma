/// <reference types="node" />
// Zinciri Kırma — "Jarvis" sesli asistanı: Siri / iPhone Kestirmeler ile görev ve alarm ekleme (Vercel Node fonksiyonu).
//
// POST /api/siri-task   başlık: x-api-key: <kişiye özel anahtar, zk_…>   (yedek: /api/siri-task?key=…)
//   gövde: { "text": "yarın sabah 8'e spor için alarm kur" }  ya da  { "text": "yarın saat 15'te 1 saat tasarım çalışması" }
//  1. Anahtar doğrulanır (api/_keys.ts). Uygulama sahibi dışındaki hesaplar 24 saatte en çok SIRI_PUBLIC_LIMIT (10) istek yapar.
//  2. Claude cümleyi İstanbul saatine göre ayrıştırır (yapılandırılmış çıktı: eylem, kategori, başlık, gün, saat, süre).
//     "alarm"/"uyandır" geçen cümle her zaman alarmdır; ISO tarihleri, varsayılanlar ve sesli onay src/shared/siri.ts'de kodla üretilir.
//  3. Alarm da görev de Supabase'deki tasks tablosuna yazılır: uygulama açılınca eşitlemeyle takvimde ve günlük listede görünür.
//     Alarm, o saatte "⏰ <başlık>" adlı kısa bir görev olarak eklenir.
//  4. Yanıt (HTTP 200): { action, title, date, startTime, endTime, isoStart, isoEnd, reply }
//     Kestirme action "alarm" ise iPhone alarmı kurar, "task" ise takvime etkinlik ekler, sonra reply'ı seslendirir.
//     Hata yanıtlarında da { action: "error", reply, error } döner: kestirme hiçbir şey eklemeden hatayı seslendirir.
//
// Aynı cümle aynı dakika içinde yeniden gelirse (Kestirmeler'in yeniden denemesi) ikinci görev açılmaz.
//
// Vercel ortam değişkenleri:
//   ANTHROPIC_API_KEY, EXPO_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY
//   COACH_ALLOWED_EMAILS   uygulama sahibinin hesapları (sınırsız)
//   SIRI_PUBLIC_LIMIT      (isteğe bağlı) diğer hesapların 24 saatlik sınırı, varsayılan 10
//   SIRI_SECRET_KEY        (geçiş dönemi) eski ortak anahtar; kestirmeler kişisel anahtara geçince silinmeli

import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import Anthropic from '@anthropic-ai/sdk';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { buildPlan, SIRI_SCHEMA, SIRI_SYSTEM, type SiriPlan, toReply, zoneNow } from '../src/shared/siri.js';
import { clean, isOwner, keyUser, SiriError } from './_keys.js';

type Req = IncomingMessage & { body?: unknown };

const MODEL = 'claude-opus-5-5';
const MAX_TEXT = 500;

const Parsed = z.object({
  action: z.enum(['alarm', 'task']),
  category: z.enum(['todo', 'project', 'shopping', 'call']),
  title: z.string(),
  date: z.string(),
  startTime: z.string().nullable(),
  durationMinutes: z.number().nullable(),
});

/** Gövde: JSON ({ text }) ya da düz metin. Alan adı büyük/küçük harf ve "metin"/"cumle" farkına toleranslı. */
function readText(body: unknown): string | null {
  let b = body;
  if (typeof body === 'string') {
    try {
      b = JSON.parse(body);
    } catch {
      return clean(body) || null;
    }
  }
  if (b && typeof b === 'object' && !Array.isArray(b)) {
    for (const [k, v] of Object.entries(b)) {
      if (['text', 'metin', 'cumle', 'cümle'].includes(clean(k).toLocaleLowerCase('tr-TR')) && typeof v === 'string') return clean(v) || null;
    }
  }
  return null;
}

/**
 * Günlük hak: önce yer ayrılır, sonra sayılır; aynı anda gelen istekler sınırı birlikte aşamaz. Cümle kayda yazılmaz.
 * Dönen kimlik, işin sonunda kaydı "ok" ya da "failed" yapmak için.
 */
async function reserve(sb: SupabaseClient, userId: string, keyId: string | null): Promise<string> {
  const limit = Math.max(1, Number(process.env.SIRI_PUBLIC_LIMIT) || 10);
  const at = new Date().toISOString();
  const row = await sb
    .from('ingest_logs')
    .insert({ user_id: userId, key_id: keyId, source: 'siri', raw_text: '', captured_at: at, status: 'partial' })
    .select('id')
    .single();
  if (row.error) throw new Error(row.error.message);
  const id = row.data.id as string;
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const used = await sb
    .from('ingest_logs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('source', 'siri')
    .neq('status', 'failed')
    .gte('created_at', since);
  if (used.error) throw new Error(used.error.message);
  if ((used.count ?? 0) > limit) {
    await finish(sb, id, 'failed');
    throw new SiriError(429, `Bugünlük sesli görev hakkın doldu (${limit}). Yarın yine ekleyebilirsin; uygulamadan eklemek her zaman serbest.`);
  }
  return id;
}

async function finish(sb: SupabaseClient, id: string | null, status: 'ok' | 'failed') {
  if (id) await sb.from('ingest_logs').update({ status }).eq('id', id);
}

async function parseWithClaude(text: string, now: ReturnType<typeof zoneNow>): Promise<z.infer<typeof Parsed>> {
  const client = new Anthropic();
  const res = await client.beta.messages.create(
    {
      model: MODEL,
      max_tokens: 2048,
      // Güvenlik sınıflandırıcısı reddederse istek aynı çağrı içinde uygun modelle yeniden çalışır.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SIRI_SYSTEM,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SIRI_SCHEMA } },
      messages: [
        {
          role: 'user',
          content: `Şimdi (Türkiye saati): ${now.date} ${now.weekday}, saat ${now.time}.\n\n<cumle>${text.replaceAll('</cumle>', '')}</cumle>`,
        },
      ],
    },
    { timeout: 20_000, maxRetries: 1 },
  );
  if (res.stop_reason === 'refusal') throw new SiriError(422, 'Bu cümleden görev çıkaramadım. Başka türlü söyler misin?');
  if (res.stop_reason === 'max_tokens') throw new SiriError(502, 'Ayrıştırma yarım kaldı. Tekrar dene.');
  const json = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  try {
    return Parsed.parse(JSON.parse(json));
  } catch {
    throw new SiriError(502, 'Ayrıştırma sonucu okunamadı. Tekrar dene.');
  }
}

/** Aynı kullanıcı + cümle + dakika → aynı kimlik (yeniden denemede çift görev olmaz). UUID biçiminde. */
function stableId(userId: string, text: string, minute: string): string {
  const h = createHash('sha256').update(`siri|${userId}|${text.toLocaleLowerCase('tr-TR')}|${minute}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function saveTask(sb: SupabaseClient, userId: string, slot: SiriPlan, id: string) {
  const at = new Date().toISOString();
  const alarm = slot.action === 'alarm';
  const { error } = await sb.from('tasks').upsert(
    {
      id,
      user_id: userId,
      category: slot.category,
      face: 'front',
      title: alarm ? `⏰ ${slot.title}` : slot.title,
      priority: alarm ? 'high' : 'medium',
      energy_required: alarm ? 'low' : 'medium',
      est_minutes: slot.durationMinutes,
      // Projeler: teslim tarihi · Alınacaklar: hedef alınma tarihi (uygulamadaki anlamıyla)
      due_date: slot.category === 'project' || slot.category === 'shopping' ? slot.date : null,
      due_time: slot.startTime,
      status: 'pending',
      source: 'ingest',
      source_ref: alarm ? 'siri-alarm' : 'siri',
      plan_date: slot.date,
      is_minimum: false,
      needs_review: false,
      slot_start: slot.isoStart,
      slot_end: slot.isoEnd,
      created_at: at,
      updated_at: at,
    },
    { onConflict: 'id', ignoreDuplicates: true },
  );
  if (error) throw new Error(error.message);
}

function claudeError(e: unknown): SiriError {
  if (e instanceof SiriError) return e;
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return new SiriError(503, 'Claude anahtarı geçersiz (ANTHROPIC_API_KEY).');
  if (e instanceof Anthropic.RateLimitError) return new SiriError(503, 'Claude şu an yoğun. Birazdan tekrar dene.');
  if (e instanceof Anthropic.APIConnectionTimeoutError) return new SiriError(504, 'Ayrıştırma zaman aşımına uğradı. Tekrar dene.');
  if (e instanceof Anthropic.APIError) return new SiriError(502, 'Claude şu an yanıt veremiyor. Tekrar dene.');
  return new SiriError(500, 'Görev eklenemedi. Birazdan tekrar dene.');
}

export default async function handler(req: Req, res: ServerResponse) {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  // Kestirmeler hata kodunda da gövdeyi okur: action "error" iken hiçbir şey eklenmez, reply seslendirilir.
  const fail = (status: number, message: string) => send(status, { action: 'error', reply: message, error: message });
  if (req.method !== 'POST') return fail(405, 'Yalnızca POST.');

  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const dbKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !dbKey || !process.env.ANTHROPIC_API_KEY) return fail(503, 'Jarvis henüz kurulmadı, Vercel ortam değişkenleri eksik.');

  const sb = createClient(url, dbKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let slot: string | null = null;
  try {
    const owner = await keyUser(sb, req);
    if (!owner) return fail(401, 'Anahtar geçersiz. Uygulamada Ayarlar, Kestirmeler bölümünden yeni anahtar üret.');

    const text = readText(req.body);
    if (!text) return fail(400, 'Seni duyamadım. Gövdede text alanı olmalı.');
    if (text.length > MAX_TEXT) return fail(400, `Cümle en çok ${MAX_TEXT} karakter olabilir.`);

    const { userId } = owner;
    // Claude'un faturası uygulama sahibine gelir: diğer hesaplar günlük hakla sınırlı.
    if (!owner.legacy && !(await isOwner(sb, userId))) slot = await reserve(sb, userId, owner.keyId);
    const now = zoneNow(new Date());
    const parsed = await parseWithClaude(text, now);
    const result = buildPlan(parsed, text, now);
    if (!result.ok) {
      await finish(sb, slot, 'failed');
      return fail(422, result.reason === 'alarm_no_time' ? 'Alarm için bir saat söylemedin. Örneğin yarın sabah 8 de.' : 'Cümlede bir görev bulamadım.');
    }
    await saveTask(sb, userId, result.plan, stableId(userId, text, `${now.date}T${now.time}`));
    await finish(sb, slot, 'ok');
    return send(200, toReply(result.plan));
  } catch (e) {
    const err = claudeError(e);
    // Hak dolduysa kayıt zaten kapandı; diğer hatalarda ayrılan yer geri verilir.
    if (err.status !== 429) await finish(sb, slot, 'failed').catch(() => {});
    // Ham hata yalnızca sunucu kaydına; cümle yazılmaz.
    console.error('siri-task:', e instanceof Error ? `${e.name}: ${e.message.slice(0, 300)}` : 'bilinmeyen hata');
    return fail(err.status, err.message);
  }
}
