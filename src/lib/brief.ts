// Günlük brifing + günün takvimi: buluttan okunur, son hâli cihazda saklanır (çevrimdışı açılış).
// Yenileme anları: açılış, gün değişimi, giriş, uygulamanın öne gelmesi, bağlantının dönmesi, 5 dakikada bir.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { dayKey } from '@/lib/date';
import { supabase } from '@/lib/supabase';
import { addDays } from '@/shared/day-plan';
import { eventOnDay, type EventSpan } from '@/shared/events';

export interface Brief {
  headline: string;
  body: string;
  updatedAt: string;
}

export interface DayEvent extends EventSpan {
  id: string;
  title: string;
  location: string | null;
}

interface BriefState {
  /** Verinin sahibi; hesap değişince eski veri gösterilmez. */
  userId: string | null;
  day: string | null;
  brief: Brief | null;
  events: DayEvent[];
  /** Son başarılı okuma (gerçek saat). */
  fetchedAt: string | null;
  // Kalıcı değil
  loading: boolean;
  error: string | null;
}

const EMPTY: BriefState = {
  userId: null,
  day: null,
  brief: null,
  events: [],
  fetchedAt: null,
  loading: false,
  error: null,
};

export const useBriefStore = create<BriefState>()(
  persist((): BriefState => EMPTY, {
    name: 'zinciri-kirma/brief',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ userId, day, brief, events, fetchedAt }) => ({ userId, day, brief, events, fetchedAt }),
  }),
);

/** Her istek bir sıra numarası alır; geç dönen eski yanıt yenisini ezmez. */
let seq = 0;

export async function refreshBrief(day: string): Promise<void> {
  if (!supabase) return;
  const my = ++seq;
  const stale = () => my !== seq;

  // Diskten yükleme bitmeden yazarsak eski kopya yeni veriyi ezer.
  if (!useBriefStore.persist.hasHydrated()) {
    await new Promise<void>((resolve) => {
      const off = useBriefStore.persist.onFinishHydration(() => {
        off();
        resolve();
      });
      if (useBriefStore.persist.hasHydrated()) resolve();
    });
  }

  const { data: auth, error: authError } = await supabase.auth.getSession();
  if (stale()) return;
  // Çevrimdışıyken oturum yenilenemezse bu "çıkış yapıldı" demek değildir: saklanan kopya kalır.
  if (authError) {
    useBriefStore.setState({ loading: false, error: 'Brifing yenilenemedi. Bağlantını kontrol et.' });
    return;
  }
  const userId = auth.session?.user.id;
  if (!userId) {
    useBriefStore.setState(EMPTY);
    return;
  }

  // Başka hesaba ya da güne ait içeriği hemen bırak.
  const s = useBriefStore.getState();
  if (s.userId !== userId || s.day !== day) useBriefStore.setState({ ...EMPTY, userId, day });
  useBriefStore.setState({ loading: true });

  try {
    const [b, e] = await Promise.all([
      supabase.from('briefs').select('headline,body,updated_at').eq('user_id', userId).eq('day', day).maybeSingle(),
      // Kaba aralık; kesin gün eşlemesi eventOnDay ile.
      supabase
        .from('calendar_events')
        .select('id,title,starts_at,ends_at,all_day,location')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .lt('starts_at', `${addDays(day, 2)}T00:00:00Z`)
        .or(
          `ends_at.gt."${addDays(day, -1)}T00:00:00Z",and(ends_at.is.null,starts_at.gte."${addDays(day, -1)}T00:00:00Z")`,
        )
        .order('starts_at', { ascending: true }),
    ]);
    if (stale()) return;
    const err = b.error ?? e.error;
    if (err) throw new Error(err.message);

    useBriefStore.setState({
      userId,
      day,
      brief: b.data
        ? { headline: b.data.headline as string, body: b.data.body as string, updatedAt: b.data.updated_at as string }
        : null,
      events: ((e.data ?? []) as DayEvent[]).filter((x) => eventOnDay(x, day, dayKey)),
      fetchedAt: new Date().toISOString(),
      loading: false,
      error: null,
    });
  } catch {
    // Son bilinen brifing ekranda kalır; yalnızca durum bildirilir.
    if (!stale()) useBriefStore.setState({ loading: false, error: 'Brifing yenilenemedi. Bağlantını kontrol et.' });
  }
}

const REFRESH_MS = 5 * 60_000;

/** Kökte bir kez: brifingi güncel tutar. */
export function useBriefEngine(enabled: boolean, today: string) {
  useEffect(() => {
    if (!supabase || !enabled) return;
    const run = () => void refreshBrief(today);

    run();
    const { data: auth } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        seq++; // yoldaki yanıtlar çıkıştan sonra yazılmasın
        useBriefStore.setState(EMPTY);
      } else if (event === 'SIGNED_IN') {
        setTimeout(run, 0); // Supabase: geri çağırma içinde istemciyi doğrudan çağırma
      }
    });
    const app = AppState.addEventListener('change', (st) => st === 'active' && run());
    const timer = setInterval(() => AppState.currentState === 'active' && run(), REFRESH_MS);
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    if (web) window.addEventListener('online', run);

    return () => {
      auth.subscription.unsubscribe();
      app.remove();
      clearInterval(timer);
      if (web) window.removeEventListener('online', run);
    };
  }, [enabled, today]);
}
