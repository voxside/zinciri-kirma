/// <reference types="node" />
// Zinciri Kırma — görev özeti (Vercel Node fonksiyonu): özeti JSONBin'e yazar.
//
// JSONBin Master Key bütün JSONBin hesabını yönetir; bu yüzden yalnızca sunucuda durur, koda ve istemciye girmez.
// İstek Supabase oturumuyla doğrulanır; yalnızca izinli e-postalar yazabilir.
//
// Vercel ortam değişkenleri:
//   JSONBIN_MASTER_KEY     JSONBin anahtarı
//   COACH_ALLOWED_EMAILS, EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_KEY (zaten var)

import type { IncomingMessage, ServerResponse } from 'node:http';

import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { MAX_BRIEF, MAX_TASKS, MAX_TITLE } from '../src/shared/summary.js';

type Req = IncomingMessage & { body?: unknown };

const BIN_URL = 'https://api.jsonbin.io/v3/b/6b0f0c1c9ae09061bb8fc222';
const TIMEOUT_MS = 8_000;

const Body = z.object({
  streakDays: z.number().int().min(0).max(100_000),
  brief: z.string().max(MAX_BRIEF),
  tasks: z.array(z.string().min(1).max(MAX_TITLE)).max(MAX_TASKS),
  balance: z.number().int().min(0).max(10_000_000),
  character: z.string().min(1).max(40),
  inventory: z.array(z.string().min(1).max(60)).max(MAX_TASKS),
  activeMainCat: z.enum(['erkek', 'kiz']),
  repairedChainStatus: z.enum(['saglam', 'kirik', 'onarildi']),
  characterMultipliers: z.record(z.string().max(40), z.number().min(1).max(3)),
  characterInterestTags: z.record(z.string().max(40), z.string().max(40)),
  customTimerMinutes: z.number().int().min(1).max(1440).nullable(),
  deadlineDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});

const allowed = () =>
  (process.env.COACH_ALLOWED_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

export default async function handler(req: Req, res: ServerResponse) {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'PUT') return send(405, { error: 'Yalnızca PUT.' });

  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;
  const master = process.env.JSONBIN_MASTER_KEY?.trim();
  const list = allowed();
  if (!url || !key || !master || list.length === 0) return send(503, { error: 'Özet henüz kurulmadı.', code: 'not_configured' });

  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
  if (!token) return send(401, { error: 'Giriş gerekli.' });

  try {
    const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: auth } = await sb.auth.getUser(token);
    const user = auth?.user;
    if (!user) return send(401, { error: 'Oturum geçersiz.' });
    if (!user.email_confirmed_at || !list.includes((user.email ?? '').toLowerCase())) return send(403, { error: 'Bu hesapta açık değil.' });

    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return send(400, { error: 'İstek geçersiz.' });

    // JSONBIN_URL yalnızca testler içindir.
    const out = await fetch(process.env.JSONBIN_URL ?? BIN_URL, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Master-Key': master },
      body: JSON.stringify(parsed.data),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!out.ok) {
      console.error('summary: JSONBin', out.status);
      return send(502, { error: 'Özet yazılamadı.' });
    }
    return send(200, { ok: true });
  } catch (e) {
    console.error('summary:', e instanceof Error ? e.name : 'bilinmeyen hata');
    return send(502, { error: 'Özet yazılamadı.' });
  }
}
