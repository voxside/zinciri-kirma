// Hesap kapısı: hesapsız kişi uygulamayı gezebilir; bir şey eklemek, tamamlamak ya da satın almak istediğinde kayıt
// penceresi açılır (src/components/account-gate.tsx). Kilidin depolara bağlandığı yer: src/lib/guest-guard.ts

import { create } from 'zustand';

import { installGuestGuard } from '@/lib/guest-guard';
import { isSupabaseConfigured } from '@/lib/supabase';

/** unknown: oturum henüz okunmadı (açılışın ilk anı). */
export type SessionState = 'unknown' | 'guest' | 'member';
export type AccountMode = 'signup' | 'signin';

interface Gate {
  session: SessionState;
  open: boolean;
  mode: AccountMode;
  /** Yeşil bilgi satırı (ör. "E-postan onaylandı") */
  info: string | null;
  /** Pencerenin neden açıldığı */
  reason: string | null;
}

export const useAccountGate = create<Gate>(() => ({ session: 'unknown', open: false, mode: 'signup', info: null, reason: null }));

/** Oturum değişti (use-sync.ts). Giriş yapılınca pencere kendiliğinden kapanır. */
export const setSession = (session: SessionState) =>
  useAccountGate.setState(session === 'member' ? { session, open: false } : { session });

export function openAccount(mode: AccountMode, opts: { info?: string; reason?: string } = {}) {
  useAccountGate.setState({ open: true, mode, info: opts.info ?? null, reason: opts.reason ?? null });
}

export const closeAccount = () => useAccountGate.setState({ open: false });

/**
 * Hesapsız gezen kişi: bulut bağlı ve oturum olmadığı kesin. Oturum henüz okunmadıysa kilit yok: giriş yapmış kişi
 * açılışın ilk anında kayıt penceresiyle karşılaşmasın. Bulut bağlı değilse (yerel geliştirme) uygulama kilitsiz çalışır.
 */
export const isGuest = () => isSupabaseConfigured && useAccountGate.getState().session === 'guest';

export const LOCKED_REASON = 'Bunu yapmak için bir hesabın olmalı. Hesap açmak ücretsiz; verilerin buluta yedeklenir, telefonun değişse de kaybolmaz.';

installGuestGuard(isGuest, () => openAccount('signup', { reason: LOCKED_REASON }));
