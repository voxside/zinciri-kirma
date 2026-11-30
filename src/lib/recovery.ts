// "Şifremi unuttum" akışı: e-posta → kod → yeni şifre.
//
// E-posta ve sayaç cihazda saklanır: iPhone, kodu okumak için Posta'ya geçince uygulamayı bellekten atabilir;
// dönüşte kod adımından devam edilir. Kod, şifre ve oturum hiçbir zaman saklanmaz.

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupabaseClient } from '@supabase/supabase-js';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { createRecoveryClient, signInWithPassword } from '@/lib/supabase';
import {
  type AuthErrorLike,
  authMessage,
  CODE_TTL_S,
  countsAsAttempt,
  MAX_ATTEMPTS,
  normalizeEmail,
  requestOutcome,
  secondsLeft,
  verifyMessage,
} from '@/shared/auth-rules';

export type RecoveryStep = 'off' | 'email' | 'code' | 'password';

interface RecoveryState {
  step: RecoveryStep;
  email: string;
  /** Son kodun istendiği an (ms) */
  sentAt: number;
  attempts: number;
}

const INITIAL: RecoveryState = { step: 'off', email: '', sentAt: 0, attempts: 0 };

export const useRecovery = create<RecoveryState>()(
  persist((): RecoveryState => INITIAL, {
    name: 'zinciri-kirma/recovery',
    storage: createJSONStorage(() => AsyncStorage),
    // Yeni şifre adımının oturumu bellekte olduğundan kalıcı değildir; yeniden açılışta kod adımına dönülür.
    partialize: (s) => ({ ...s, step: s.step === 'password' ? ('code' as const) : s.step }),
    merge: (saved, current) => {
      const s = { ...current, ...(saved as Partial<RecoveryState>) };
      // Kodu çoktan ölmüş bir akışı canlandırma.
      return s.step === 'code' && secondsLeft(s.sentAt, CODE_TTL_S, Date.now()) === 0 ? INITIAL : s;
    },
  }),
);

let client: SupabaseClient | null = null;
const errorOf = (e: unknown): AuthErrorLike =>
  e && typeof e === 'object' && 'message' in e ? (e as AuthErrorLike) : { message: String(e) };

export function startRecovery(email: string) {
  useRecovery.setState({ ...INITIAL, step: 'email', email: normalizeEmail(email) });
}

/** Akışı kapatır; giriş ekranına dönülür. */
export const finishRecovery = () => useRecovery.setState(INITIAL);

export function cancelRecovery() {
  const c = client;
  client = null;
  if (useRecovery.getState().step === 'password') void c?.auth.signOut({ scope: 'local' }).catch(() => {});
  useRecovery.setState(INITIAL);
}

/** Kod ister (ilk istek ve tekrar gönderme). */
export async function requestCode(email: string): Promise<void> {
  client ??= createRecoveryClient();
  const address = normalizeEmail(email);
  let error: AuthErrorLike | null = null;
  try {
    error = (await client.auth.resetPasswordForEmail(address)).error;
  } catch (e) {
    error = errorOf(e);
  }
  const outcome = requestOutcome(error);
  if (!outcome.ok) throw new Error(outcome.message);
  useRecovery.setState({ step: 'code', email: address, sentAt: Date.now(), attempts: 0 });
}

export async function verifyCode(code: string): Promise<void> {
  client ??= createRecoveryClient();
  const s = useRecovery.getState();
  const expired = secondsLeft(s.sentAt, CODE_TTL_S, Date.now()) === 0;
  if (expired || s.attempts >= MAX_ATTEMPTS) {
    throw new Error(verifyMessage({ message: '' }, { expired, attemptsLeft: MAX_ATTEMPTS - s.attempts }));
  }
  let error: AuthErrorLike | null = null;
  try {
    const r = await client.auth.verifyOtp({ email: s.email, token: code, type: 'recovery' });
    error = r.error ?? (r.data.session ? null : { message: 'no session' });
  } catch (e) {
    error = errorOf(e);
  }
  if (error) {
    const attempts = s.attempts + (countsAsAttempt(error) ? 1 : 0);
    useRecovery.setState({ attempts });
    throw new Error(verifyMessage(error, { expired: false, attemptsLeft: MAX_ATTEMPTS - attempts }));
  }
  useRecovery.setState({ step: 'password' });
}

/** Yeni şifreyi kaydeder, eski oturumların hepsini kapatır, bu cihazda giriş yapar. */
export async function setNewPassword(password: string): Promise<{ signedIn: boolean }> {
  const { email } = useRecovery.getState();
  if (!client) {
    useRecovery.setState({ step: 'code' });
    throw new Error('Oturum süresi doldu. Yeni bir kod iste.');
  }
  let error: AuthErrorLike | null = null;
  try {
    error = (await client.auth.updateUser({ password })).error;
  } catch (e) {
    error = errorOf(e);
  }
  if (error) throw new Error(authMessage(error));

  // Şifreyi başkası biliyor olabilir: tüm cihazlardaki eski oturumlar düşsün.
  await client.auth.signOut({ scope: 'global' }).catch(() => {});
  client = null;
  try {
    await signInWithPassword(email, password);
    return { signedIn: true };
  } catch {
    return { signedIn: false };
  }
}
