// Seviye, Halka bakiyesi ve bekleyen sandıklar: zincir kayıtları + açılmış sandıklar − harcananlar. Kazanç saklanmaz, hesaplanır.

import { useMemo } from 'react';

import { useToday } from '@/hooks/use-day';
import { useTimeStore } from '@/lib/app-time';
import { economyOf, type EcoDay } from '@/shared/economy';
import { type Chest, chestCoins, chests, levelOf, totalXp } from '@/shared/game';
import { balanceOf } from '@/shared/market';
import { openedChests, purchases } from '@/shared/settings';
import { useSettings } from '@/store/settings-store';

export function useGame() {
  const { today, todayTasks, progress, chainDays } = useToday();
  const entries = useSettings((s) => s.entries);
  // Zaman simülasyonunda sandık açılmaz: deneme, gerçek hesaba yazılmasın.
  const simulated = useTimeStore((s) => s.offsetMs !== 0);
  return useMemo(() => {
    const xp = totalXp(chainDays, today, progress);
    const lv = levelOf(xp);
    const list = chests(chainDays, today, progress);
    const opened = new Set(openedChests(entries));
    const pending: Chest[] = simulated ? [] : list.filter((c) => !opened.has(c.day));
    const days: Record<string, EcoDay> = {};
    for (const [day, d] of Object.entries(chainDays)) days[day] = { status: d.status, earnedPoints: d.earnedPoints, targetPoints: d.targetPoints, done: d.snapshot?.done.length ?? 0 };
    const done = todayTasks.filter((x) => x.status === 'done').length;
    const economy = economyOf(days, today, { status: progress.status, earnedPoints: progress.earnedPoints, targetPoints: progress.targetPoints, done });
    const minted = economy.minted + chestCoins(list, opened);
    return { xp, level: lv.level, into: lv.into, need: lv.need, economy, minted, coins: balanceOf(minted, purchases(entries)), pending };
  }, [chainDays, today, todayTasks, progress, entries, simulated]);
}
