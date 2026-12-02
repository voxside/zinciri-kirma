/// <reference types="node" />
// Zinciri Kırma — Siri / iPhone Kestirmeler ile sesli görev ekleme (Vercel Node fonksiyonu).
//
// POST /api/siri-task   başlık: x-api-key: <SIRI_SECRET_KEY>   gövde: { "text": "yarın saat 15:00'te 1 saat spor yapıcaz" }
//  1. Anahtar doğrulanır (sabit süreli karşılaştırma).
//  2. Claude cümleyi İstanbul saatine göre ayrıştırır (yapılandırılmış çıktı); varsayılanlar src/shared/siri.ts'de uygulanır.
//  3. Görev Supabase'deki tasks tablosuna yazılır: uygulama açılınca eşitlemeyle takvimde ve günlük listede görünür.
//     (JSONBin uygulamanın gönderdiği salt-okunur bir özettir; görev orada tutulmaz, uygulama bir sonraki eşitlemede özete katar.)
//  4. Yanıt: { title, date, startTime, endTime, isoStart, isoEnd, durationMinutes } — Kestirmeler bununla takvime etkinlik ekler.
//
// Aynı cümle aynı dakika içinde yeniden gelirse (Kestirmeler'in yeniden denemesi) ikinci görev açılmaz.
//
// Vercel ortam değişkenleri:
//   SIRI_SECRET_KEY        Kestirmeler'in x-api-key başlığında göndereceği uzun, rastgele anahtar (YENİ)
//   SIRI_USER_EMAIL        (isteğe bağlı) görevin ekleneceği hesap; yoksa COACH_ALLOWED_EMAILS'teki ilk e-posta
//   ANTHROPIC_API_KEY, COACH_ALLOWED_EMAILS, EXPO_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY (zaten var)

import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import Anthropic from '@anthropic-ai/sdk';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { buildSlot, SIRI_SCHEMA, SIRI_SYSTEM, type SiriSlot, zoneNow } from '../src/shared/siri.js';

type Req = IncomingMessage & { body?: unknown };

const MODEL = 'claude-opus-5-5';
const MAX_TEXT = 500;

const Parsed = z.object({
  title: z.string(),
  date: z.string(),
  startTime: z.string().nullable(),
  durationMinutes: z.number().nullable(),
});

class SiriError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const digest = (s: string) => createHash('sha256').update(s).digest();
/** Sabit süreli karşılaştırma: anahtarın uzunluğu ve içeriği yanıt süresinden sızmaz. */
const sameKey = (given: string, secret: string) => timingSafeEqual(digest(given), digest(secret));

/** Gövde: JSON ({ text }) ya da düz metin. */
function readText(body: unknown): string | null {
  let b = body;
  if (typeof body === 'string') {
    try {
      b = JSON.parse(body);
    } catch {
      return body.trim() || null;
    }
  }
  if (b && typeof b === 'object' && 'text' in b && typeof (b as { text: unknown }).text === 'string') return (b as { text: string }).text.trim() || null;
  return null;
}

/** Görevin ekleneceği hesap (tek kullanıcılı uygulama: izinli e-posta). */
async function resolveUser(sb: SupabaseClient): Promise<string> {
  const email = (process.env.SIRI_USER_EMAIL ?? process.env.COACH_ALLOWED_EMAILS?.split(',')[0] ?? '').trim().toLowerCase();
  if (!email) throw new SiriError(503, 'Sunucu yapılandırılmadı (SIRI_USER_EMAIL eksik).');
  for (let page = 1; page <= 5; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const user = data.users.find((u) => (u.email ?? '').toLowerCase() === email);
    if (user) return user.id;
    if (data.users.length < 200) break;
  }
  throw new SiriError(503, 'Görevin ekleneceği hesap bulunamadı.');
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
  if (res.stop_reason === 'refusal') throw new SiriError(422, 'Bu cümleden görev çıkarılamadı.');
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

async function saveTask(sb: SupabaseClient, userId: string, slot: SiriSlot, id: string) {
  const at = new Date().toISOString();
  const { error } = await sb.from('tasks').upsert(
    {
      id,
      user_id: userId,
      category: 'todo',
      face: 'front',
      title: slot.title,
      priority: 'medium',
      energy_required: 'medium',
      est_minutes: slot.durationMinutes,
      due_time: slot.startTime,
      status: 'pending',
      source: 'ingest',
      source_ref: 'siri',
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
  return new SiriError(500, 'Görev eklenemedi.');
}

export default async function handler(req: Req, res: ServerResponse) {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'POST') return send(405, { error: 'Yalnızca POST.' });

  const secret = process.env.SIRI_SECRET_KEY ?? '';
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const dbKey = process.env.SUPABASE_SECRET_KEY;
  if (secret.length < 16 || !url || !dbKey || !process.env.ANTHROPIC_API_KEY)
    return send(503, { error: 'Siri görevi henüz kurulmadı (Vercel ortam değişkenleri eksik).' });

  const given = req.headers['x-api-key'];
  if (typeof given !== 'string' || !sameKey(given, secret)) return send(401, { error: 'Anahtar geçersiz.' });

  const text = readText(req.body);
  if (!text) return send(400, { error: 'Gövdede "text" alanı olmalı.' });
  if (text.length > MAX_TEXT) return send(400, { error: `Cümle en çok ${MAX_TEXT} karakter olabilir.` });

  try {
    const now = zoneNow(new Date());
    const sb = createClient(url, dbKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const [userId, parsed] = await Promise.all([resolveUser(sb), parseWithClaude(text, now)]);
    const slot = buildSlot(parsed, now);
    if (!slot) return send(422, { error: 'Cümlede bir görev bulunamadı.' });
    await saveTask(sb, userId, slot, stableId(userId, text, `${now.date}T${now.time}`));
    return send(200, slot);
  } catch (e) {
    const err = claudeError(e);
    // Ham hata yalnızca sunucu kaydına; cümle yazılmaz.
    console.error('siri-task:', e instanceof Error ? `${e.name}: ${e.message.slice(0, 300)}` : 'bilinmeyen hata');
    return send(err.status, { error: err.message });
  }
}
