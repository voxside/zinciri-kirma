import { useEffect } from 'react';

import { useBriefStore } from '@/lib/brief';
import { pushSummary, resetSummary } from '@/lib/summary';
import { useSyncStatus } from '@/lib/sync';

/**
 * Kökte bir kez. Görev, rutin ve zincir değişiklikleri zaten eşitlemeyi başlatır; özet eşitleme bitince gider.
 * Brifing yenilenince de gider (bu oturumda en az bir eşitleme yapıldıysa).
 * Böylece eski veriyle açılan bir cihaz, güncel özetin üzerine yazmaz.
 */
export function useSummaryEngine(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const offSync = useSyncStatus.subscribe((s, prev) => {
      if (s.status === 'signed_out') resetSummary();
      else if (s.status === 'idle' && s.lastSyncedAt !== prev.lastSyncedAt) void pushSummary();
    });
    const offBrief = useBriefStore.subscribe((s, prev) => {
      const changed = s.brief !== prev.brief || s.day !== prev.day || s.loading !== prev.loading;
      if (changed && !s.loading && useSyncStatus.getState().lastSyncedAt) void pushSummary();
    });
    return () => {
      offSync();
      offBrief();
    };
  }, [enabled]);
}
