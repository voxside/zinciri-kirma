// Seviye, Halka bakiyesi, envanter ve bekleyen sandıklar. Kazanç ve kayıp saklanmaz, hesaplanır (src/lib/game-state.ts).

import { useMemo } from 'react';

import { useToday } from '@/hooks/use-day';
import { useTimeStore } from '@/lib/app-time';
import { gameState } from '@/lib/game-state';
import type { Chest } from '@/shared/game';
import { useSettings } from '@/store/settings-store';

export function useGame() {
  const { today, todayTasks, progress, chainDays } = useToday();
  const entries = useSettings((s) => s.entries);
  // Zaman simülasyonunda sandık açılmaz: deneme, gerçek hesaba yazılmasın.
  const simulated = useTimeStore((s) => s.offsetMs !== 0);
  return useMemo(() => {
    const g = gameState(chainDays, today, progress, todayTasks.filter((x) => x.status === 'done').length, entries);
    const pending: Chest[] = simulated ? [] : g.chests;
    return { ...g, pending };
  }, [chainDays, today, todayTasks, progress, entries, simulated]);
}
