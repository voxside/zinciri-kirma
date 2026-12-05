// "Günaydın" balonlarının o gün kapatılanları. Yalnızca bu cihazda tutulur: buluta gitmez, hesap kilidine takılmaz
// (salt görünüm; puana, markete, zincire etkisi yok). Kurallar: src/shared/aquarium.ts

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { type Greeted, markGreeted, NO_GREETED } from '@/shared/aquarium';

interface GreetState {
  seen: Greeted;
  /** Diskten okundu mu: okunmadan balon gösterilmez (kapatılmış balon bir an görünüp kaybolmasın). */
  ready: boolean;
}

export const useGreetings = create<GreetState>()(
  persist((): GreetState => ({ seen: NO_GREETED, ready: false }), {
    name: 'zinciri-kirma/greetings',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ seen }) => ({ seen }),
  }),
);

// Disk okunmadan yazılırsa eski kayıt silinir; hazır işareti okuma bitince konur.
const markReady = () => useGreetings.setState({ ready: true });
if (useGreetings.persist.hasHydrated()) markReady();
else useGreetings.persist.onFinishHydration(markReady);

export function dismissGreeting(day: string, id: string) {
  if (!useGreetings.getState().ready) return;
  useGreetings.setState((s) => ({ seen: markGreeted(s.seen, day, id) }));
}
