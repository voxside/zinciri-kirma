// Zincir kırıldı mı, bu cihazda (ya da başka cihazda) görüldü mü, o an sahnede ne vardı?

import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';

import { useGame } from '@/hooks/use-game';
import { useCharacters } from '@/lib/characters';
import { purchaseDays } from '@/lib/game-state';
import { useTimeStore } from '@/lib/app-time';
import { useSyncStatus } from '@/lib/sync';
import { inventoryOf } from '@/shared/loss';
import { loadoutOf, type MarketItem, type Slot } from '@/shared/market';
import { equippedItems, seenLosses } from '@/shared/settings';
import { clearEquipped, markLossSeen, useSettings } from '@/store/settings-store';

export interface LossEvent {
  day: string;
  /** Kırılma anında takılı olanlar */
  worn: Partial<Record<Slot, MarketItem>>;
  /** Düşen ürün sayısı */
  count: number;
  coins: number;
}

/** Simülasyonda görülenler yalnızca bellekte kalır. */
const useSeenInSim = create<{ days: string[] }>(() => ({ days: [] }));

/** Oturum yoksa ya da bağlantı kurulamıyorsa bu kadar beklenir. */
const WAIT_MS = 5000;

/**
 * Öteki cihazın son kaydı gelmeden karar verilmez: orada gün tamamlanmış olabilir.
 * Bu yüzden ilk eşitlemenin bitmesi (ya da bağlantı olmadığının anlaşılması) beklenir.
 */
function useSettled(): boolean {
  const { status, lastSyncedAt } = useSyncStatus();
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setWaited(true), WAIT_MS);
    return () => clearTimeout(id);
  }, []);
  return !!lastSyncedAt || status === 'off' || status === 'paused' || status === 'error' || (waited && status === 'signed_out');
}

export function useLoss(): { event: LossEvent | null; done: () => void } {
  const game = useGame();
  const entries = useSettings((s) => s.entries);
  const items = useCharacters((s) => s.items);
  const simulated = useTimeStore((s) => s.offsetMs !== 0);
  const inSim = useSeenInSim((s) => s.days);
  const settled = useSettled();
  const { loss, lossBefore, coins } = game;
  const open = !!loss && settled && !(simulated ? inSim : seenLosses(entries)).includes(loss);
  const [event, setEvent] = useState<LossEvent | null>(null);

  const fresh = useMemo<LossEvent | null>(() => {
    if (!open || !loss) return null;
    const had = inventoryOf(purchaseDays(entries), lossBefore, loss);
    return { day: loss, worn: loadoutOf(equippedItems(entries), had, items, loss), count: Object.keys(had).length, coins };
  }, [open, loss, lossBefore, entries, items, coins]);

  // Olay bir kez yakalanır: takılılar çıkarılınca animasyonun elindeki liste değişmesin.
  if (fresh && event?.day !== fresh.day) setEvent(fresh);
  if (event && !open) setEvent(null);
  const day = event?.day;
  useEffect(() => {
    if (day) clearEquipped();
  }, [day]);

  return {
    event,
    done: () => {
      if (!day) return;
      if (simulated) useSeenInSim.setState((s) => ({ days: [...s.days, day] }));
      else markLossSeen(day);
    },
  };
}
