// Web Push: bildirim izni, abonelik (push_subscriptions) ve dürtme bildirimi isteği.
// İstemcide yalnızca herkese açık VAPID anahtarı var (EXPO_PUBLIC_VAPID_PUBLIC_KEY). Gizli anahtarlar
// (VAPID_PRIVATE_KEY, SUPABASE_SECRET_KEY) yalnızca sunucuda: api/send-nudge-push.ts, api/cron/evening-reminder.ts.

import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';
import type { NudgeKey } from '@/shared/friends';

const VAPID_PUBLIC = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '';

const web = () => Platform.OS === 'web' && typeof window !== 'undefined' && typeof navigator !== 'undefined';

export function isIOS(): boolean {
  if (!web()) return false;
  const ua = navigator.userAgent;
  // iPadOS 13+ kendini Mac olarak tanıtır; dokunmatik ekranından ayrılır.
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  if (!web()) return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export const pushSupported = () => web() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/**
 * unsupported: bu tarayıcı desteklemiyor · ios-install: iPhone'da önce Ana Ekrana Ekle · no-key: sunucu anahtarı
 * kurulmadı · denied: izin reddedildi · off: açılabilir · on: açık
 */
export type PushState = 'unsupported' | 'ios-install' | 'no-key' | 'denied' | 'off' | 'on';

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (!existing) await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
  return navigator.serviceWorker.ready;
}

export async function pushState(): Promise<PushState> {
  if (isIOS() && !isStandalone()) return 'ios-install';
  if (!pushSupported()) return 'unsupported';
  if (!VAPID_PUBLIC) return 'no-key';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'off';
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

const toKey = (b64: string) => {
  const s = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};

function deviceLabel(): string {
  const ua = navigator.userAgent;
  const os = isIOS() ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Cihaz';
  return `${os}${isStandalone() ? ' (uygulama)' : ''}`;
}

/** İzin ister, abone olur, aboneliği hesaba yazar. Hata mesajı Türkçe döner. */
export async function enablePush(): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!supabase) return { ok: false, error: 'Bildirimler için giriş yap.' };
  const state = await pushState();
  if (state === 'ios-install') return { ok: false, error: 'Önce uygulamayı ana ekranına ekle.' };
  if (state === 'unsupported') return { ok: false, error: 'Bu tarayıcı bildirimleri desteklemiyor.' };
  if (state === 'no-key') return { ok: false, error: 'Bildirimler henüz kurulmadı.' };
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return { ok: false, error: 'Bildirim izni verilmedi. Tarayıcı ayarlarından açabilirsin.' };
  try {
    const reg = await registration();
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(VAPID_PUBLIC) }));
    const json = sub.toJSON();
    const { error } = await supabase.rpc('save_push_subscription', {
      p_endpoint: sub.endpoint,
      p_p256dh: json.keys?.p256dh ?? '',
      p_auth: json.keys?.auth ?? '',
      p_label: deviceLabel(),
    });
    if (error) return { ok: false, error: 'Abonelik kaydedilemedi. Tekrar dene.' };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Bildirimler açılamadı. Tekrar dene.' };
  }
}

/** Bu cihazın aboneliğini siler (diğer cihazlar etkilenmez). */
export async function disablePush(): Promise<void> {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase?.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe().catch(() => false);
}

/** Durumu izleyen küçük kanca (ekrana dönünce yeniden okunur). */
export function usePushState() {
  const [state, setState] = useState<PushState | null>(null);
  const refresh = useCallback(() => {
    pushState().then(setState, () => setState('unsupported'));
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  return { state, refresh };
}

/** Dürtme bildirimi (arka planda). Sunucu gönderenin kimliğini oturum anahtarından alır, arkadaşlığı kendisi doğrular. */
export async function sendNudgePush(receiverId: string, messageKey: NudgeKey): Promise<void> {
  if (!supabase || !web()) return;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return;
  await fetch('/api/send-nudge-push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ receiverId, messageKey }),
    keepalive: true,
  });
}

// ── Akşam hatırlatması ayarı (profiles.evening_reminder_enabled; RLS: yalnızca kendi satırı) ─────────────
export async function readEveningReminder(): Promise<boolean | null> {
  if (!supabase) return null;
  const { data: s } = await supabase.auth.getSession();
  const id = s.session?.user.id;
  if (!id) return null;
  const { data, error } = await supabase.from('profiles').select('evening_reminder_enabled').eq('id', id).maybeSingle();
  if (error || !data) return null;
  return data.evening_reminder_enabled !== false;
}

export async function writeEveningReminder(on: boolean): Promise<boolean> {
  if (!supabase) return false;
  const { data: s } = await supabase.auth.getSession();
  const id = s.session?.user.id;
  if (!id) return false;
  const { error } = await supabase.from('profiles').update({ evening_reminder_enabled: on }).eq('id', id);
  return !error;
}
