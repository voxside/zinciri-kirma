import { useEffect } from 'react';
import { AppState } from 'react-native';

import { setSession } from '@/lib/account-gate';
import { supabase } from '@/lib/supabase';
import { syncNow, useSyncStatus } from '@/lib/sync';
import { useAppStore } from '@/store/app-store';
import { useSettings } from '@/store/settings-store';

const REFRESH_MS = 20_000;

/** Kökte bir kez: oturum, uygulama öne gelişi ve yerel değişikliklerde senkronize eder. */
export function useSyncEngine(enabled: boolean) {
  useEffect(() => {
    if (!supabase || !enabled) return;
    const sb = supabase;

    const { data: authSub } = sb.auth.onAuthStateChange((event, session) => {
      setSession(session ? 'member' : 'guest');
      if (event === 'SIGNED_OUT') {
        useAppStore.getState().resetSyncCursors();
        // Sonraki hesabın ilk eşitlemesi beklensin (ilk kurulum kararı ona bağlı).
        useSyncStatus.setState({ status: 'signed_out', email: undefined, lastSyncedAt: undefined, note: undefined });
      } else if (session) {
        // Supabase: geri çağırma içinde doğrudan istemci çağrısı yapma — bir sonraki tura ertele.
        setTimeout(() => void syncNow(), 0);
      } else {
        useSyncStatus.setState({ status: 'signed_out' });
      }
    });

    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubSettings = useSettings.subscribe((s, prev) => {
      if (s.entries === prev.entries) return;
      clearTimeout(timer);
      timer = setTimeout(() => void syncNow(), 2000);
    });
    const unsubStore = useAppStore.subscribe((s, prev) => {
      if (
        s.tasks !== prev.tasks ||
        s.rules !== prev.rules ||
        s.blocks !== prev.blocks ||
        s.notes !== prev.notes ||
        s.interests !== prev.interests ||
        s.interestItems !== prev.interestItems ||
        s.interestSessions !== prev.interestSessions ||
        s.chainDays !== prev.chainDays ||
        s.pendingDeletes !== prev.pendingDeletes
      ) {
        clearTimeout(timer);
        timer = setTimeout(() => void syncNow(), 2000);
      }
    });

    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active') {
        sb.auth.startAutoRefresh();
        void syncNow();
      } else {
        sb.auth.stopAutoRefresh();
      }
    });

    // Uygulama açıkken diğer cihazdaki değişiklik en geç bu sürede görünür.
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void syncNow(true);
    }, REFRESH_MS);

    return () => {
      authSub.subscription.unsubscribe();
      unsubStore();
      unsubSettings();
      appSub.remove();
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [enabled]);
}
