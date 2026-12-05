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
import { holdBackup, useTimeStore } from './app-time';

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

/** Açar. Yedek yazılamazsa (depolama dolu) açmaz ve false döner. */
export async function enterCreative(start: Partial<CreativeState>): Promise<boolean> {
  if (useTimeStore.getState().creative) return true;
  // Sürmekte olan eşitleme bitsin: yedek, en güncel ve tamamlanmış veri olsun.
  await settleSync();
  if (useTimeStore.getState().creative) return true;
  const { offsetMs, snapshot, startedAt, simSeen, simRepairs } = useTimeStore.getState();
  // Zaman yedeği kendi yerinde kalır (mod sürerken değişmez); yedeğin içine ikinci kez konmaz, yalnızca var olduğu tutulur.
  const backup = JSON.stringify({ data: takeData(), time: { offsetMs, startedAt, simSeen, simRepairs, hadSnapshot: snapshot !== null } });
  if (!holdBackup('creative', backup)) return false;
  useCreativeState.setState({ ...FRESH, ...start });
  useTimeStore.setState({ creative: backup, tick: Date.now() });
  return true;
}

/** Yedeği geri yükler; kayıt bozuksa yalnızca modu kapatır. */
export function exitCreative(): void {
  const { creative } = useTimeStore.getState();
  if (!creative) return;
  try {
    const saved = JSON.parse(creative) as { data: string; time: Partial<ReturnType<typeof useTimeStore.getState>> & { hadSnapshot?: boolean } };
    useAppStore.setState(JSON.parse(saved.data));
    const { hadSnapshot, ...time } = saved.time;
    // Mod içinde başlayan zaman testinin yedeği atılır; öncesinden kalan yedek yerinde durur. (Eski kayıtlarda yedek içerdeydi.)
    const snapshot = 'snapshot' in time ? (time.snapshot ?? null) : hadSnapshot ? useTimeStore.getState().snapshot : null;
    useTimeStore.setState({ ...time, snapshot, creative: null, tick: Date.now() });
  } catch {
    useTimeStore.setState({ creative: null, tick: Date.now() });
  }
  useCreativeState.setState(FRESH);
  useAppStore.getState().rollover();
}

/** Kırılma animasyonunu oynatır (sonunda halka kırık kalır). */
export const playBreak = () => useCreativeState.setState((s) => ({ chain: 'saglam', breaking: true, shot: s.shot + 1 }));
