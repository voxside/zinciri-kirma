// Tanıtım ekranları (src/components/intro-slides.tsx): bu cihazda görüldü mü? Hesaptan bağımsızdır; bağlantıyı ilk kez
// açan kişi giriş ekranından önce tanıtımı görür, sonra bir daha görmez. Ayarlar'daki "Tanıtımı Tekrar Gör" yeniden açar.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface WelcomeState {
  seen: boolean;
  /** Ayarlar'dan yeniden açıldı (kalıcı değil) */
  replay: boolean;
}

export const useWelcome = create<WelcomeState>()(
  persist((): WelcomeState => ({ seen: false, replay: false }), {
    name: 'zinciri-kirma/welcome',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: (s) => ({ seen: s.seen }),
  }),
);

export function markWelcomeSeen(): void {
  useWelcome.setState({ seen: true, replay: false });
}
export function replayWelcome(): void {
  useWelcome.setState({ replay: true });
}

/** Kayıt diskten okunana dek tanıtım ya da giriş ekranı gösterilmez (bir an yanlış ekran yanıp sönmesin). */
export function useWelcomeReady(): boolean {
  const [ready, setReady] = useState(() => useWelcome.persist.hasHydrated());
  useEffect(() => {
    if (ready) return;
    const off = useWelcome.persist.onFinishHydration(() => setReady(true));
    // Okuma bu bileşen bağlanmadan bitmişse
    const id = setTimeout(() => useWelcome.persist.hasHydrated() && setReady(true), 0);
    return () => {
      off();
      clearTimeout(id);
    };
  }, [ready]);
  return ready;
}
