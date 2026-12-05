// Zayıf cihaz koruması: canlı arka plan ana ekranda akıcı çizilemiyorsa bu cihazda kendiliğinden kapanır.
// Ölçüm, sahne hazır olduktan 3 sn sonra 8 sn boyunca ekran karelerinin aralığına bakar (src/shared/perf.ts). Sonuç
// yalnızca bu cihaza yazılır, hesaba değil: başka cihazda arka plan açık kalır. Kişiselleştirme'de "Yine de aç" ile
// geçersiz kılınır ve bir daha ölçülmez.

import { Platform } from 'react-native';
import { create } from 'zustand';

import { isSlow } from '@/shared/perf';

const KEY = 'zinciri-kirma/slow-device';
const WARMUP_MS = 3000;
const SAMPLE_MS = 8000;

/** slow: kendiliğinden kapatıldı · override: kullanıcı yine de açtı · null: ölçülmedi ya da akıcı */
export type PerfMark = 'slow' | 'override' | null;

const read = (): PerfMark => {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'slow' || v === 'override' ? v : null;
  } catch {
    return null;
  }
};
const write = (v: Exclude<PerfMark, null>) => {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* gizli sekme: yalnızca bu oturum */
  }
};

export const usePerfGuard = create<{ mark: PerfMark }>(() => ({ mark: Platform.OS === 'web' && typeof window !== 'undefined' ? read() : null }));

/** Kullanıcı yavaş cihazda da canlı arka planı istiyor. */
export function allowScenery() {
  write('override');
  usePerfGuard.setState({ mark: 'override' });
}

let probed = false;

/** Canlı arka plan ana ekranda çizilirken bir kez ölçer. Ekrandan çıkılırsa ya da sekme gizlenirse ölçüm bırakılır, sonra yeniden denenir. */
export function probeFrames(): () => void {
  if (probed || usePerfGuard.getState().mark || typeof requestAnimationFrame === 'undefined' || typeof document === 'undefined') return () => {};
  probed = true;
  const gaps: number[] = [];
  let raf = 0;
  let start = 0;
  let last = 0;
  let stopped = false;
  const stop = () => {
    stopped = true;
    cancelAnimationFrame(raf);
    clearTimeout(warm);
    document.removeEventListener('visibilitychange', onHide);
  };
  const abandon = () => {
    if (stopped) return;
    stop();
    probed = false;
  };
  const onHide = () => {
    if (document.hidden) abandon();
  };
  const loop = (now: number) => {
    if (stopped) return;
    if (start) gaps.push(now - last);
    else start = now;
    last = now;
    if (now - start < SAMPLE_MS) {
      raf = requestAnimationFrame(loop);
      return;
    }
    stop();
    if (isSlow(gaps)) {
      write('slow');
      usePerfGuard.setState({ mark: 'slow' });
    }
  };
  const warm = setTimeout(() => {
    raf = requestAnimationFrame(loop);
  }, WARMUP_MS);
  document.addEventListener('visibilitychange', onHide);
  return abandon;
}
