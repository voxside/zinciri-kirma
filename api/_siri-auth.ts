/// <reference types="node" />
// Sabah kestirmesinin (morning) kimlik doğrulaması; anahtar kuralları api/siri-task.ts ile aynı. "_" ile başladığı için Vercel bunu uç nokta yapmaz.

import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

import type { SupabaseClient } from '@supabase/supabase-js';

export class SiriError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const digest = (s: string) => createHash('sha256').update(s).digest();

/** Kopyala-yapıştırla gelen görünmez karakterler (boşluk, satır sonu, sıfır genişlikli boşluk) atılır. */
const clean = (s: string) => s.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();

/**
 * Anahtar SIRI_SECRET_KEY ile aynı mı? x-api-key başlığında gelir; yedek: adresin sonunda ?key=...
 * Sabit süreli: anahtarın uzunluğu ve içeriği yanıt süresinden sızmaz.
 */
export function keyOk(req: IncomingMessage, secret: string): boolean {
  const header = req.headers['x-api-key'];
  const query = new URL(req.url ?? '/', 'http://x').searchParams.get('key');
  const raw = typeof header === 'string' && header.trim() ? header : query;
  const given = typeof raw === 'string' ? clean(raw) : '';
  return !!given && timingSafeEqual(digest(given), digest(clean(secret)));
}

/** Görevlerin sahibi (tek kullanıcılı uygulama): SIRI_USER_EMAIL, yoksa COACH_ALLOWED_EMAILS'teki ilk e-posta. */
export async function resolveUser(sb: SupabaseClient): Promise<string> {
  const email = (process.env.SIRI_USER_EMAIL ?? process.env.COACH_ALLOWED_EMAILS?.split(',')[0] ?? '').trim().toLowerCase();
  if (!email) throw new SiriError(503, 'Sunucu yapılandırılmadı (SIRI_USER_EMAIL eksik).');
  for (let page = 1; page <= 5; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const user = data.users.find((u) => (u.email ?? '').toLowerCase() === email);
    if (user) return user.id;
    if (data.users.length < 200) break;
  }
  throw new SiriError(503, 'Hesap bulunamadı.');
}
