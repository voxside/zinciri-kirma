/// <reference types="node" />
// Kestirme ve Claude bağlayıcısı anahtarları. "_" ile başladığı için Vercel bunu uç nokta yapmaz.
//
// Kişiye özel anahtar (zk_…): kullanıcı uygulamada üretir (Ayarlar → Kestirmeler). Veritabanında yalnızca SHA-256 özeti
// durur (ingest_keys); iptal edilen anahtar hemen çalışmaz olur. Anahtar x-api-key başlığında, "Authorization: Bearer …"
// ile ya da adresin sonunda ?key=… ile gelir.
//
// Geçiş dönemi: SIRI_SECRET_KEY Vercel'de durduğu sürece eski ortak anahtar da çalışır ve izin listesindeki ilk hesaba
// yazar. Kestirmeler kişisel anahtara geçince bu değişken Vercel'den silinmeli; silinince bu yol kendiliğinden kapanır.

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

export const KEY_RE = /^zk_[A-Za-z0-9_-]{20,}$/;

const digest = (s: string) => createHash('sha256').update(s).digest();

/** Kopyala-yapıştırla gelen görünmez karakterler (boşluk, satır sonu, sıfır genişlikli boşluk) atılır. */
export const clean = (s: string) => s.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();

/** Anahtar: x-api-key başlığı, "Authorization: Bearer …" ya da ?key=… */
export function readKey(req: IncomingMessage): string | null {
  const header = req.headers['x-api-key'];
  if (typeof header === 'string' && clean(header)) return clean(header);
  const bearer = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? '')?.[1];
  if (bearer && clean(bearer)) return clean(bearer);
  const query = new URL(req.url ?? '/', 'http://x').searchParams.get('key');
  return query && clean(query) ? clean(query) : null;
}

/** Kişiye özel anahtarın sahibi; anahtar yoksa ya da iptal edildiyse null. */
export async function ingestUser(sb: SupabaseClient, key: string): Promise<{ userId: string; keyId: string } | null> {
  if (!KEY_RE.test(key)) return null;
  const hash = createHash('sha256').update(key).digest('hex');
  const { data, error } = await sb.from('ingest_keys').select('id,user_id').eq('key_hash', hash).is('revoked_at', null).maybeSingle();
  if (error || !data) return null;
  await sb.from('ingest_keys').update({ last_used_at: new Date().toISOString() }).eq('id', data.id);
  return { userId: data.user_id as string, keyId: data.id as string };
}

/** Uygulama sahibinin hesapları (koçla ortak liste): yapay zekâ sınırları bunlarda geniştir. */
export const allowedEmails = () =>
  (process.env.COACH_ALLOWED_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

/** Eski ortak anahtarın yazdığı hesap: SIRI_USER_EMAIL, yoksa izin listesindeki ilk e-posta. */
async function legacyUser(sb: SupabaseClient): Promise<string> {
  const email = (process.env.SIRI_USER_EMAIL ?? allowedEmails()[0] ?? '').trim().toLowerCase();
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

export interface KeyOwner {
  userId: string;
  keyId: string | null;
  /** Eski ortak anahtarla geldi (uygulama sahibi) */
  legacy: boolean;
}

/** İsteğin anahtarından hesabı bulur: önce kişiye özel anahtar, geçiş döneminde eski ortak anahtar. Geçersizse null. */
export async function keyUser(sb: SupabaseClient, req: IncomingMessage): Promise<KeyOwner | null> {
  const given = readKey(req);
  if (!given) return null;
  if (KEY_RE.test(given)) {
    const k = await ingestUser(sb, given);
    return k ? { ...k, legacy: false } : null;
  }
  const secret = clean(process.env.SIRI_SECRET_KEY ?? '');
  // Sabit süreli: anahtarın uzunluğu ve içeriği yanıt süresinden sızmaz.
  if (secret.length >= 16 && timingSafeEqual(digest(given), digest(secret))) return { userId: await legacyUser(sb), keyId: null, legacy: true };
  return null;
}

/** Hesap uygulama sahibinin mi (e-postası doğrulanmış ve izin listesinde)? */
export async function isOwner(sb: SupabaseClient, userId: string): Promise<boolean> {
  const list = allowedEmails();
  if (!list.length) return false;
  const { data } = await sb.auth.admin.getUserById(userId);
  const u = data?.user;
  return !!u?.email_confirmed_at && list.includes((u.email ?? '').toLowerCase());
}
