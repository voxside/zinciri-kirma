/// <reference types="node" />
// Kestirmeler uç noktalarının (siri-task, morning) ortak kimlik doğrulaması. "_" ile başladığı için Vercel bunu uç nokta yapmaz.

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

/** x-api-key başlığı SIRI_SECRET_KEY ile aynı mı? Sabit süreli: anahtarın uzunluğu ve içeriği yanıt süresinden sızmaz. */
export function keyOk(req: IncomingMessage, secret: string): boolean {
  const given = req.headers['x-api-key'];
  return typeof given === 'string' && timingSafeEqual(digest(given), digest(secret));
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
