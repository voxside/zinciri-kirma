import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import { authMessage, normalizeEmail, requestOutcome } from '@/shared/auth-rules';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** .env doldurulmadıysa uygulama tamamen yerel çalışmaya devam eder. */
export const isSupabaseConfigured = !!url && !!key;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, key!, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

/**
 * Şifre sıfırlama için ayrı, yalnızca bellekte yaşayan istemci. Kod doğrulanınca oluşan oturum burada kalır:
 * yeni şifre belirlenmeden uygulama "giriş yapılmış" sayılmaz, senkron başlamaz, yarıda bırakılırsa iz kalmaz.
 */
export function createRecoveryClient(): SupabaseClient {
  if (!isSupabaseConfigured) throw new Error('Supabase yapılandırılmadı.');
  return createClient(url!, key!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'zinciri-recovery',
    },
  });
}

// Giriş: e-posta + şifre. (Bağlantılı giriş iPhone ana ekran uygulamasında sorun çıkarır:
// bağlantı Safari'de açılır ve Safari ile ana ekran uygulamasının verisi ayrıdır.)

const siteOrigin = () => (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined);

export async function signInWithPassword(email: string, password: string) {
  if (!supabase) throw new Error('Supabase yapılandırılmadı.');
  const { error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
  if (error) throw new Error(authMessage(error));
}

/** Hesap açar. E-posta onayı gerekiyorsa `needsConfirmation: true` döner. */
export async function signUpWithPassword(email: string, password: string): Promise<{ needsConfirmation: boolean }> {
  if (!supabase) throw new Error('Supabase yapılandırılmadı.');
  const { data, error } = await supabase.auth.signUp({
    email: normalizeEmail(email),
    password,
    options: { emailRedirectTo: siteOrigin() },
  });
  if (error) throw new Error(authMessage(error));
  return { needsConfirmation: !data.session };
}

/** Onay e-postasını yeniden gönderir. Kayıtlı olan ve olmayan adres aynı sonucu alır (kimin üye olduğu anlaşılmasın). */
export async function resendConfirmation(email: string) {
  if (!supabase) throw new Error('Supabase yapılandırılmadı.');
  const { error } = await supabase.auth.resend({ type: 'signup', email: normalizeEmail(email), options: { emailRedirectTo: siteOrigin() } });
  return requestOutcome(error);
}

export async function signOut() {
  await supabase?.auth.signOut();
}
