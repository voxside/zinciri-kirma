import { useEffect } from 'react';

import { pushSummary, resetSummary } from '@/lib/summary';
import { useSyncStatus } from '@/lib/sync';

/**
 * Kökte bir kez. Görev, rutin ve zincir değişiklikleri zaten eşitlemeyi başlatır; özet eşitleme bitince gider.
 * Böylece eski veriyle açılan bir cihaz, güncel özetin üzerine yazmaz.
 */
export function useSummaryEngine(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    return useSyncStatus.subscribe((s, prev) => {
      if (s.status === 'signed_out') resetSummary();
      else if (s.status === 'idle' && s.lastSyncedAt !== prev.lastSyncedAt) void pushSummary();
    });
  }, [enabled]);
}
