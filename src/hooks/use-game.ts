// Seviye, Halka bakiyesi, envanter, figür çarpanı ve zincir onarımı. Hiçbiri saklanmaz, hesaplanır (src/lib/game-state.ts).

import { useMemo } from 'react';
import { create } from 'zustand';

import { useToday } from '@/hooks/use-day';
import { useTimeStore } from '@/lib/app-time';
import { useCharacters } from '@/lib/characters';
import { gameState } from '@/lib/game-state';
import type { Chest } from '@/shared/game';
import { useAppStore } from '@/store/app-store';
import { useSettings } from '@/store/settings-store';

/** Zaman simülasyonunda yapılan onarımlar yalnızca bellekte kalır. */
export const useSimRepairs = create<{ days: string[] }>(() => ({ days: [] }));

export function useGame() {
  const { today, todayTasks, progress, chainDays } = useToday();
  const entries = useSettings((s) => s.entries);
  const items = useCharacters((s) => s.items);
  const interests = useAppStore((s) => s.interests);
  const sessions = useAppStore((s) => s.interestSessions);
  const simRepairs = useSimRepairs((s) => s.days);
  // Zaman simülasyonunda sandık açılmaz: deneme, gerçek hesaba yazılmasın.
  const simulated = useTimeStore((s) => s.offsetMs !== 0);
  return useMemo(() => {
    const done = todayTasks.filter((x) => x.status === 'done').map((x) => x.title);
    const g = gameState({ chainDays, today, progress, done, entries, items, interests, sessions, simRepairs: simulated ? simRepairs : [] });
    const pending: Chest[] = simulated ? [] : g.chests;
    return { ...g, pending };
  }, [chainDays, today, todayTasks, progress, entries, items, interests, sessions, simulated, simRepairs]);
}
