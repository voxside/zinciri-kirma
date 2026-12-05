// Merkezi uygulama saati. Uygulamadaki tüm "şu an" okumaları buradan geçer;
// Zaman Test Paneli bir kaydırma (offset) uygulayarak saati simüle eder.
//
// Not: Senkronizasyon meta verisi (updatedAt) bilinçli olarak GERÇEK saati kullanır
// (realNowIso) — simülasyon bulut verisini bozmasın.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface TimeState {
  /** Gerçek saate eklenen ms. 0 = gerçek saat. */
  offsetMs: number;
  /** Simülasyon başlarken alınan veri yedeği (JSON). Gerçek saate dönünce geri yüklenir. */
  snapshot: string | null;
  /** Test oturumu ne zaman başladı (gerçek saat)? */
  startedAt: string | null;
  /** Simülasyonda görülen kırılmalar ve yapılan onarımlar (sayfa yenilense de kalır, gerçek saate dönünce silinir) */
  simSeen: string[];
  simRepairs: string[];
  /** Yaratıcı Mod yedeği (JSON). Doluysa mod açıktır ve uygulama simülasyonda sayılır (src/lib/creative.ts). */
  creative: string | null;
  /** Test paneli düğmesi görünsün mü? */
  panelEnabled: boolean;
  /** Geliştirici araçları (Hafıza'da sürüm satırına 7 kez dokununca açılır). */
  devMode: boolean;
  /** Kalıcı değil: son "tik" anı (gerçek ms). Ekranların saate tepki vermesi için. */
  tick: number;
}

export const useTimeStore = create<TimeState>()(
  persist(
    (): TimeState => ({
      offsetMs: 0,
      snapshot: null,
      startedAt: null,
      simSeen: [],
      simRepairs: [],
      creative: null,
      panelEnabled: __DEV__,
      devMode: __DEV__,
      tick: Date.now(),
    }),
    {
      name: 'zinciri-kirma/time',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ offsetMs: s.offsetMs, snapshot: s.snapshot, startedAt: s.startedAt, simSeen: s.simSeen, simRepairs: s.simRepairs, creative: s.creative, panelEnabled: s.panelEnabled, devMode: s.devMode }),
    },
  ),
);

/** Uygulamanın "şu an"ı (simülasyon dahil). new Date() yerine bunu kullan. */
export function getCurrentAppTime(): Date {
  return new Date(Date.now() + useTimeStore.getState().offsetMs);
}

export const appNowIso = () => getCurrentAppTime().toISOString();
/** Senkronizasyon için gerçek saat. */
export const realNowIso = () => new Date().toISOString();

/** Simülasyon: saat kaydırılmış ya da Yaratıcı Mod açık. Gerçek hesaba yazan her yer buna bakar. */
const sandboxed = (s: Pick<TimeState, 'offsetMs' | 'creative'>) => s.offsetMs !== 0 || s.creative !== null;
export const isTimeTraveling = () => sandboxed(useTimeStore.getState());
export const useSimulated = () => useTimeStore(sandboxed);

/** Kökte bir kez: saati her 30 sn'de bir "tikletir". */
export function startClock(): () => void {
  const id = setInterval(() => useTimeStore.setState({ tick: Date.now() }), 30_000);
  return () => clearInterval(id);
}

/** React: uygulama saatine abone ol (ms). Saat değişince / her tikte yeniden çizer. */
export function useAppNow(): number {
  const offset = useTimeStore((s) => s.offsetMs);
  const tick = useTimeStore((s) => s.tick);
  return tick + offset;
}
