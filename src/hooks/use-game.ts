// Seviye, sikke ve bekleyen sandıklar: zincir kayıtları + açılmış sandıklardan hesaplanır.

import { useMemo } from 'react';

import { useToday } from '@/hooks/use-day';
import { useTimeStore } from '@/lib/app-time';
import { type Chest, chestCoins, chests, levelOf, totalXp } from '@/shared/game';
import { openedChests } from '@/shared/settings';
import { useSettings } from '@/store/settings-store';

export function useGame() {
  const { today, progress, chainDays } = useToday();
  const entries = useSettings((s) => s.entries);
  // Zaman simülasyonunda sandık açılmaz: deneme, gerçek hesaba yazılmasın.
  const simulated = useTimeStore((s) => s.offsetMs !== 0);
  return useMemo(() => {
    const xp = totalXp(chainDays, today, progress);
    const lv = levelOf(xp);
    const list = chests(chainDays, today, progress);
    const opened = new Set(openedChests(entries));
    const pending: Chest[] = simulated ? [] : list.filter((c) => !opened.has(c.day));
    return { xp, ...lv, coins: lv.coins + chestCoins(list, opened), pending };
  }, [chainDays, today, progress, entries, simulated]);
}
