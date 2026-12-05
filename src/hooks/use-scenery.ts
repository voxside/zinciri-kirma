// Canlı arka plan gerçekten açık mı? Ayar açık olsa da bu cihaz akıcı çizemediyse kapalıdır (src/lib/perf-guard.ts).

import { usePerfGuard } from '@/lib/perf-guard';
import { usePrefs } from '@/store/settings-store';

export function useScenery(): boolean {
  const { scenery } = usePrefs();
  const slow = usePerfGuard((s) => s.mark === 'slow');
  return scenery && !slow;
}
