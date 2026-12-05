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
  /** Geliştirici araçları (Ayarlar'da sürüm satırına 7 kez dokununca açılır). */
  devMode: boolean;
  /** Kalıcı değil: son "tik" anı (gerçek ms). Ekranların saate tepki vermesi için. */
  tick: number;
}

// ── Yedekler ────────────────────────────────────────────────────────────────
// Simülasyon yedekleri görev/zincir verisinin tam kopyasıdır, büyüktür. Saat kaydının içinde iç içe durunca kayıt şişer;
// tarayıcı sınırı aşılınca yazma sessizce başarısız olur ve yedek kaybolabilirdi. Web'de her yedek kendi anahtarında
// durur ve simülasyon yalnızca yedek gerçekten yazılabildiyse başlar (holdBackup). iOS/Android'de yedekler saat
// kaydında kalır.
const BACKUP_KEYS = { snapshot: 'zinciri-kirma/backup-time', creative: 'zinciri-kirma/backup-creative' } as const;
export type BackupName = keyof typeof BACKUP_KEYS;

const local = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};
/** Anahtarına başarıyla yazılmış son değer (aynı büyük metin iki kez yazılmasın). */
const written: Partial<Record<BackupName, string | null>> = {};

/** Yedeği kendi anahtarına yazar; depolama doluysa false. */
export function holdBackup(name: BackupName, value: string | null): boolean {
  const ls = local();
  if (!ls) return true;
  if (name in written && written[name] === value) return true;
  try {
    if (value === null) ls.removeItem(BACKUP_KEYS[name]);
    else ls.setItem(BACKUP_KEYS[name], value);
    written[name] = value;
    return true;
  } catch {
    return false;
  }
}

function readBackup(name: BackupName): string | null {
  try {
    const value = local()?.getItem(BACKUP_KEYS[name]) ?? null;
    written[name] = value;
    return value;
  } catch {
    return null;
  }
}

/** Yedek saat kaydına da yazılsın mı? (anahtar yoksa ya da anahtarına yazılamadıysa: hiçbir koşulda kaybolmasın) */
const keepInline = (name: BackupName, value: string | null) => value !== null && (!local() || written[name] !== value);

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
      partialize: (s) => ({
        offsetMs: s.offsetMs,
        startedAt: s.startedAt,
        simSeen: s.simSeen,
        simRepairs: s.simRepairs,
        panelEnabled: s.panelEnabled,
        devMode: s.devMode,
        ...(keepInline('snapshot', s.snapshot) ? { snapshot: s.snapshot } : {}),
        ...(keepInline('creative', s.creative) ? { creative: s.creative } : {}),
      }),
      // Eski sürümde yedekler saat kaydının içindeydi: varsa onlar alınır (ardından kendi anahtarlarına taşınır).
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<TimeState>;
        return { ...current, ...p, snapshot: p.snapshot ?? readBackup('snapshot'), creative: p.creative ?? readBackup('creative') };
      },
    },
  ),
);

// Yedek değişince kendi anahtarına yazılır (bitince silinir). Başlarken yazılabildiği holdBackup ile önceden denenir.
useTimeStore.subscribe((s, prev) => {
  if (s.snapshot !== prev.snapshot) holdBackup('snapshot', s.snapshot);
  if (s.creative !== prev.creative) holdBackup('creative', s.creative);
});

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
