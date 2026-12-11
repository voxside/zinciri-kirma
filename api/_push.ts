/// <reference types="node" />
// Web Push gönderimi (dürtme ve akşam hatırlatması ortak). "_" ile başladığı için Vercel bunu uç nokta yapmaz.
// Gizli anahtarlar yalnızca burada, sunucuda okunur: VAPID_PRIVATE_KEY ve veritabanı gizli anahtarı.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import webpush from 'web-push';

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  icon?: string;
}

interface SubRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface SendResult {
  sent: number;
  failed: number;
  cleaned: number;
  /** En az bir cihaza ulaşan kullanıcılar */
  reached: Set<string>;
}

/** Sunucu istemcisi: mevcut SUPABASE_SECRET_KEY (yoksa SUPABASE_SERVICE_ROLE_KEY). Yoksa null. */
export function adminClient(): SupabaseClient | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

let configured: boolean | null = null;
/** VAPID ayarı; eksikse false (uç nokta 503 döner). */
export function vapidReady(): boolean {
  if (configured !== null) return configured;
  const pub = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!pub || !priv || !subject) return (configured = false);
  webpush.setVapidDetails(subject, pub, priv);
  return (configured = true);
}

/** Verilen kullanıcıların bütün cihazlarına paralel gönderir; 404/410 dönen (süresi dolmuş) abonelikleri siler. */
export async function sendToUsers(sb: SupabaseClient, payloads: Map<string, PushPayload>): Promise<SendResult> {
  const result: SendResult = { sent: 0, failed: 0, cleaned: 0, reached: new Set() };
  const ids = [...payloads.keys()];
  if (!ids.length) return result;
  const { data, error } = await sb.from('push_subscriptions').select('id,user_id,endpoint,p256dh,auth').in('user_id', ids);
  if (error) throw new Error(`abonelikler okunamadı: ${error.message}`);
  const subs = (data ?? []) as SubRow[];

  const settled = await Promise.allSettled(
    subs.map((s) =>
      webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ icon: '/icons/icon-192.png', ...payloads.get(s.user_id) }),
        { TTL: 60 * 60 * 6, urgency: 'normal' },
      ),
    ),
  );

  const gone: string[] = [];
  settled.forEach((r, i) => {
    const s = subs[i];
    if (r.status === 'fulfilled') {
      result.sent++;
      result.reached.add(s.user_id);
      return;
    }
    result.failed++;
    const code = (r.reason as { statusCode?: number } | undefined)?.statusCode;
    if (code === 404 || code === 410) gone.push(s.id);
  });
  if (gone.length) {
    const del = await sb.from('push_subscriptions').delete().in('id', gone);
    if (!del.error) result.cleaned = gone.length;
  }
  return result;
}
