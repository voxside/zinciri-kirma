// Kişiye özel kestirme / Claude bağlayıcısı anahtarları (ingest_keys). Anahtar cihazda üretilir, kullanıcıya bir kez
// gösterilir; veritabanına yalnızca SHA-256 özeti yazılır (sunucu: api/_keys.ts). Satırlar RLS ile yalnızca sahibine açık.

import { supabase } from '@/lib/supabase';

export interface KeyRow {
  id: string;
  prefix: string;
  label: string;
  lastUsedAt: string | null;
  createdAt: string;
}

export const LABEL_MAX = 40;

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Yeni anahtar: "zk_" + 32 rastgele bayt (base64url). Sunucudaki biçim kuralıyla aynı. */
export function newKey(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return `zk_${base64url(bytes)}`;
}

async function userId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

export async function listKeys(): Promise<KeyRow[]> {
  if (!supabase || !(await userId())) return [];
  const { data, error } = await supabase
    .from('ingest_keys')
    .select('id,key_prefix,label,last_used_at,created_at')
    .is('revoked_at', null)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error('Anahtarlar okunamadı. İnternetini kontrol edip tekrar dene.');
  return (data ?? []).map((r) => ({
    id: r.id as string,
    prefix: r.key_prefix as string,
    label: (r.label as string | null) ?? '',
    lastUsedAt: (r.last_used_at as string | null) ?? null,
    createdAt: r.created_at as string,
  }));
}

/** Anahtarı üretip kaydeder; tam anahtarı yalnızca bu dönüşte verir (bir daha okunamaz). */
export async function createKey(label: string): Promise<string> {
  const uid = await userId();
  if (!supabase || !uid) throw new Error('Anahtar üretmek için önce giriş yap.');
  if (!globalThis.crypto?.subtle) throw new Error('Bu tarayıcı güvenli anahtar üretemiyor.');
  const key = newKey();
  const { error } = await supabase.from('ingest_keys').insert({
    user_id: uid,
    key_hash: await sha256Hex(key),
    key_prefix: key.slice(0, 8),
    label: label.trim().slice(0, LABEL_MAX) || 'Kestirme',
  });
  if (error) throw new Error('Anahtar kaydedilemedi. İnternetini kontrol edip tekrar dene.');
  return key;
}

/** İptal edilen anahtar sunucuda hemen çalışmaz olur. */
export async function revokeKey(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('ingest_keys').update({ revoked_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error('Anahtar iptal edilemedi. Tekrar dene.');
}

/** Panoya kopyalar; tarayıcı izin vermezse false (metin ekranda seçilebilir kalır). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** iCloud kestirme bağlantısı (uygulama sahibi Vercel'e yazar). Yalnızca icloud.com/shortcuts adresi kabul edilir. */
export function shortcutLink(value: string | undefined): string | null {
  const v = (value ?? '').trim();
  return /^https:\/\/www\.icloud\.com\/shortcuts\/[A-Za-z0-9]+$/.test(v) ? v : null;
}
