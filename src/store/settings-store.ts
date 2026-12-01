// Kişisel ayarlar: cihazda saklanır, oturum açıksa hesapla eşitlenir (src/lib/sync.ts).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { isTimeTraveling, realNowIso } from '@/lib/app-time';
import { buyEntry, chestKey, DEFAULT_PREFS, equipEntry, lossEntry, mvdKey, parseSettings, petKey, type Prefs, prefsOf, type SettingsMap } from '@/shared/settings';

interface SettingsState {
  /** Ayarların eşitlendiği hesap; başka hesaba geçince ayarlar taşınmaz. */
  ownerId: string | null;
  entries: SettingsMap;
}

export const useSettings = create<SettingsState>()(
  persist((): SettingsState => ({ ownerId: null, entries: {} }), {
    name: 'zinciri-kirma/settings',
    storage: createJSONStorage(() => AsyncStorage),
    merge: (saved, current) => {
      const s = saved as Partial<SettingsState> | undefined;
      return { ...current, ownerId: s?.ownerId ?? null, entries: parseSettings(s?.entries) };
    },
  }),
);

export function setPrefs(patch: Partial<Prefs>) {
  const at = realNowIso();
  useSettings.setState((s) => ({
    entries: { ...s.entries, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, { v, at }])) },
  }));
}

/** Görünümü sıfırlar; koç profili kullanıcının yazdığı içeriktir, silinmez. */
export const resetPrefs = () => {
  const { coachProfile: _keep, ...look } = DEFAULT_PREFS;
  setPrefs(look);
};

/** Zor gün modu diğer cihazlara da gitsin. Zaman simülasyonundaki denemeler gitmez. */
export function recordMvd(day: string, on: boolean) {
  if (isTimeTraveling()) return;
  useSettings.setState((s) => ({ entries: { ...s.entries, [mvdKey(day)]: { v: on, at: realNowIso() } } }));
}

/** İlgi alanının petini elle seç. Zaman simülasyonundaki denemeler kaydedilmez. */
export function choosePet(interestId: string, species: string) {
  if (isTimeTraveling()) return;
  useSettings.setState((s) => ({ entries: { ...s.entries, [petKey(interestId)]: { v: species, at: realNowIso() } } }));
}

/** Tam gün sandığını aç (kalıcı; diğer cihazlara da gider). */
export function openChest(day: string) {
  if (isTimeTraveling()) return;
  useSettings.setState((s) => ({ entries: { ...s.entries, [chestKey(day)]: { v: true, at: realNowIso() } } }));
}

/** Market: öde ve (yeri varsa) hemen tak. Zaman simülasyonunda satın alınmaz. */
export function buyItem(key: string, price: number, equip?: { slot: string; id: string }) {
  if (isTimeTraveling()) return;
  const at = realNowIso();
  useSettings.setState((s) => ({
    entries: { ...s.entries, [buyEntry(key)]: { v: price, at }, ...(equip ? { [equipEntry(equip.slot)]: { v: equip.id, at } } : {}) },
  }));
}

/** Yere ürün tak; boş id çıkarır. */
export function equipItem(slot: string, id: string) {
  if (isTimeTraveling()) return;
  useSettings.setState((s) => ({ entries: { ...s.entries, [equipEntry(slot)]: { v: id, at: realNowIso() } } }));
}

/** Zincir kırıldı: takılı ne varsa çıkar (bakiye ve ödemeler olduğu gibi kalır). */
export function clearEquipped() {
  if (isTimeTraveling()) return;
  const at = realNowIso();
  const { entries } = useSettings.getState();
  const worn = Object.entries(entries).filter(([k, e]) => k.startsWith('equip:') && e.v !== '');
  if (worn.length) useSettings.setState({ entries: { ...entries, ...Object.fromEntries(worn.map(([k]) => [k, { v: '', at }])) } });
}

/** Kırılma animasyonu görüldü (öteki cihazlarda yeniden oynamaz). */
export function markLossSeen(day: string) {
  if (isTimeTraveling()) return;
  useSettings.setState((s) => ({ entries: { ...s.entries, [lossEntry(day)]: { v: true, at: realNowIso() } } }));
}

export const getPrefs = (): Prefs => prefsOf(useSettings.getState().entries);

export function usePrefs(): Prefs {
  const entries = useSettings((s) => s.entries);
  return useMemo(() => prefsOf(entries), [entries]);
}
