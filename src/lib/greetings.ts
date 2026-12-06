// Ana karakterin selamlarının (Günaydın, İyi geceler) son gösterildiği günler. Yalnızca bu cihazda tutulur: buluta
// gitmez, hesap kilidine takılmaz (salt görünüm; puana, markete, zincire etkisi yok). Kurallar: src/shared/aquarium.ts

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { type GreetKind, type GreetLog, markGreet, NO_GREETS } from '@/shared/aquarium';

interface GreetState {
  log: GreetLog;
  /** Diskten okundu mu: okunmadan balon gösterilmez (bugün gösterilmiş selam yeniden çıkmasın). */
  ready: boolean;
}

export const useGreetings = create<GreetState>()(
  persist((): GreetState => ({ log: NO_GREETS, ready: false }), {
    name: 'zinciri-kirma/greetings',
    version: 1,
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ log }) => ({ log }),
    // Eski kayıt (canlı başına "dokunuldu" listesi) yeni kurala çevrilemez; bugünkü selam bir kez daha görünebilir.
    migrate: () => ({ log: NO_GREETS }),
  }),
);

// Disk okunmadan yazılırsa eski kayıt silinir; hazır işareti okuma bitince konur.
const markReady = () => useGreetings.setState({ ready: true });
if (useGreetings.persist.hasHydrated()) markReady();
else useGreetings.persist.onFinishHydration(markReady);

/** Balon gösterildiği anda çağrılır: o gün aynı selam bir daha çıkmaz. */
export function recordGreeting(kind: GreetKind, day: string) {
  if (!useGreetings.getState().ready) return;
  useGreetings.setState((s) => ({ log: markGreet(s.log, kind, day) }));
}
