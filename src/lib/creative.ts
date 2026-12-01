// Yaratıcı Mod: figürleri ve sahne durumlarını gerçek hesaba dokunmadan deneme alanı.
//
// Yalıtım
// - Açılırken görev/zincir verisinin ve zaman ayarının yedeği alınır (useTimeStore.creative). Yedek varken uygulama
//   "simülasyonda" sayılır: buluta görev yazılmaz, JSONBin özeti gitmez, satın alma/takma/onarım kayıtları yazılmaz,
//   zaman testi sıfırlama işareti bırakmaz.
// - Test seçimleri (figür, sanal bakiye/seviye, kırık zincir) yalnızca bellektedir; hiçbir yere kaydedilmez.
// - Çıkınca yedek geri yüklenir. Sayfa yenilenir ya da uygulama kapanırsa açılışta kendiliğinden geri yüklenir.

import { create } from 'zustand';

import { settleSync } from '@/lib/sync';
import type { CatId } from '@/shared/figures';
import type { CatMood } from '@/shared/game';
import type { Slot } from '@/shared/market';
import { PERSISTED_KEYS, useAppStore } from '@/store/app-store';
import { useTimeStore } from './app-time';

export interface CreativeState {
  cat: CatId;
  /** Yer → ürün (boş: yok) */
  worn: Partial<Record<Slot, string>>;
  placed: string[];
  chain: 'saglam' | 'kirik';
  /** Kaçıncı kırılma denemesi (çatlak deseni buna bağlı) */
  shot: number;
  breaking: boolean;
  coins: number;
  level: number;
  /** null: günün gerçek ruh hali */
  mood: CatMood | null;
}

const FRESH: CreativeState = { cat: 'kor', worn: {}, placed: [], chain: 'saglam', shot: 0, breaking: false, coins: 500, level: 10, mood: null };
export const useCreativeState = create<CreativeState>(() => FRESH);
export const setCreative = (patch: Partial<CreativeState>) => useCreativeState.setState(patch);
export const crackSeed = (s: Pick<CreativeState, 'shot'>) => `yaratici-${s.shot}`;

/** Açık mı? (bileşenler) */
export const useCreativeOn = () => useTimeStore((s) => s.creative !== null);

const takeData = () => {
  const s = useAppStore.getState();
  return JSON.stringify(Object.fromEntries(PERSISTED_KEYS.map((k) => [k, s[k]])));
};

export async function enterCreative(start: Partial<CreativeState>): Promise<void> {
  if (useTimeStore.getState().creative) return;
  // Sürmekte olan eşitleme bitsin: yedek, en güncel ve tamamlanmış veri olsun.
  await settleSync();
  if (useTimeStore.getState().creative) return;
  const { offsetMs, snapshot, startedAt, simSeen, simRepairs } = useTimeStore.getState();
  useCreativeState.setState({ ...FRESH, ...start });
  useTimeStore.setState({ creative: JSON.stringify({ data: takeData(), time: { offsetMs, snapshot, startedAt, simSeen, simRepairs } }), tick: Date.now() });
}

/** Yedeği geri yükler; kayıt bozuksa yalnızca modu kapatır. */
export function exitCreative(): void {
  const { creative } = useTimeStore.getState();
  if (!creative) return;
  try {
    const saved = JSON.parse(creative) as { data: string; time: Partial<ReturnType<typeof useTimeStore.getState>> };
    useAppStore.setState(JSON.parse(saved.data));
    useTimeStore.setState({ ...saved.time, creative: null, tick: Date.now() });
  } catch {
    useTimeStore.setState({ creative: null, tick: Date.now() });
  }
  useCreativeState.setState(FRESH);
  useAppStore.getState().rollover();
}

/** Kırılma animasyonunu oynatır (sonunda halka kırık kalır). */
export const playBreak = () => useCreativeState.setState((s) => ({ chain: 'saglam', breaking: true, shot: s.shot + 1 }));
