// Market: katalog + sahiplik + cüzdan. Satın alma ayarlar kaydına yazılır (hesapla eşitlenir); kazanç hesaplanır.

import { useEffect, useMemo } from 'react';

import { useGame } from '@/hooks/use-game';
import { useLossPending } from '@/hooks/use-loss';
import { useToday } from '@/hooks/use-day';
import { isLinkIntact, taskPoints } from '@/lib/chain';
import { loadCharacters, useCharacters } from '@/lib/characters';
import { useCreativeOn, useCreativeState } from '@/lib/creative';
import { addDays } from '@/lib/date';
import { rankNextTasks } from '@/lib/order';
import { getCurrentAppTime, useSimulated } from '@/lib/app-time';
import { tasksToGo } from '@/shared/economy';
import { catOf } from '@/shared/figures';
import { loadoutOf, type MarketItem, offerOf, type Offer, ownedCount, priceOf, seriesCount, type Slot } from '@/shared/market';
import { equippedItems } from '@/shared/settings';
import { useAppStore } from '@/store/app-store';
import { useSettings } from '@/store/settings-store';

/** Takılı ürünler (ana ekranda çizilenler). Zincir kırıldıysa önceki ürünler sayılmaz. */
export function useLoadout(): Partial<Record<Slot, MarketItem>> {
  const entries = useSettings((s) => s.entries);
  const items = useCharacters((s) => s.items);
  const today = useAppStore((s) => s.today);
  const game = useGame();
  // Kırılma animasyonu oynayana dek sahne kırılmadan önceki halini korur: figürler yok olmaz, düşer.
  const pending = useLossPending();
  const stock = pending ? game.before.inventory : game.inventory;
  useEffect(() => {
    void loadCharacters();
  }, []);
  const creative = useCreativeOn();
  const worn = useCreativeState((s) => s.worn);
  return useMemo(() => loadoutOf(creative ? (worn as Record<string, string>) : equippedItems(entries), stock, items, today), [creative, worn, entries, stock, items, today]);
}

/** En uzun sağlam zincir (bugün dahil). */
export function bestStreak(days: Record<string, { status: string }>, today: string, live: string): number {
  const ok = Object.keys(days).filter((d) => d < today && isLinkIntact(days[d].status));
  if (isLinkIntact(live)) ok.push(today);
  let best = 0;
  let run = 0;
  let prev = '';
  for (const d of ok.sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    prev = d;
    best = Math.max(best, run);
  }
  return best;
}

export interface MarketRow {
  item: MarketItem;
  offer: Offer;
  price: number;
  equipped: boolean;
  /** Prestij: kaç tane alındı */
  count: number;
  /** Hedefe yaklaşınca: kaç görev kaldı */
  togo: number;
}

export function useMarket() {
  const game = useGame();
  const { today, todayTasks, progress, chainDays } = useToday();
  const items = useCharacters((s) => s.items);
  const rules = useAppStore((s) => s.rules);
  const simulated = useSimulated();
  const loadout = useLoadout();

  const rows = useMemo<MarketRow[]>(() => {
    const bought = game.inventory;
    const best = bestStreak(chainDays, today, progress.status);
    const count = ownedCount(bought, items);
    const pending = rankNextTasks(todayTasks, rules, getCurrentAppTime());
    const points = pending.map(taskPoints);
    const live = game.live;
    const closes = !isLinkIntact(progress.status) && pending.length > 0;
    return items.map((item) => {
      const price = priceOf(item, bought);
      const found = offerOf(item, game.coins, bought, today, best, count);
      // Kırık zincire yeni figür giremez: önce onarım.
      const offer = game.chain === 'kirik' && found !== 'owned' ? 'locked' : found;
      return {
        item,
        offer,
        price,
        equipped: loadout[item.slot]?.id === item.id,
        count: item.series ? seriesCount(bought, item.id) : 0,
        togo: offer === 'near' ? tasksToGo(price - game.coins, points, today, live, game.economy, closes) : 0,
      };
    });
  }, [chainDays, today, progress, items, todayTasks, rules, game.coins, game.economy, game.inventory, game.live, game.chain, loadout]);

  return { rows, simulated, game, loadout };
}

/** Seçili ana kedi */
export function useMainCat() {
  const entries = useSettings((s) => s.entries);
  const creative = useCreativeOn();
  const test = useCreativeState((s) => s.cat);
  return creative ? test : catOf(equippedItems(entries).cat);
}
