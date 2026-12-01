// Oyun durumu tek yerden: seviye, Halka bakiyesi, envanter ve kayıp. Kancalar ve JSONBin özeti aynı hesabı kullanır.

import { dayKey } from '@/lib/date';
import { economyOf, type EcoDay } from '@/shared/economy';
import { chestCoins, chests, levelOf, totalXp } from '@/shared/game';
import { inventoryOf, lossDays, type Purchase } from '@/shared/loss';
import { balanceOf } from '@/shared/market';
import { openedChests, purchaseList, purchases, type SettingsMap } from '@/shared/settings';
import type { ChainDay } from '@/types/models';

interface LiveDay {
  status: string;
  earnedPoints: number;
  targetPoints: number;
}

export function purchaseDays(entries: SettingsMap): Purchase[] {
  return purchaseList(entries).map((p) => ({ key: p.key, price: p.price, day: dayKey(new Date(p.at)) }));
}

export function gameState(chainDays: Record<string, ChainDay>, today: string, progress: LiveDay, done: number, entries: SettingsMap) {
  const xp = totalXp(chainDays, today, progress);
  const lv = levelOf(xp);
  const list = chests(chainDays, today, progress);
  const opened = new Set(openedChests(entries));
  const days: Record<string, EcoDay> = {};
  for (const [day, d] of Object.entries(chainDays)) days[day] = { status: d.status, earnedPoints: d.earnedPoints, targetPoints: d.targetPoints, done: d.snapshot?.done.length ?? 0 };
  const economy = economyOf(days, today, { status: progress.status, earnedPoints: progress.earnedPoints, targetPoints: progress.targetPoints, done });
  const minted = economy.minted + chestCoins(list, opened);
  const losses = lossDays(chainDays, today);
  const loss = losses.at(-1);
  return {
    xp,
    level: lv.level,
    into: lv.into,
    need: lv.need,
    economy,
    minted,
    coins: balanceOf(minted, purchases(entries)),
    chests: list.filter((c) => !opened.has(c.day)),
    /** Son kayıp günü ve ondan önceki */
    loss,
    lossBefore: losses.at(-2),
    inventory: inventoryOf(purchaseDays(entries), loss),
  };
}
