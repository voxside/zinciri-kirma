// Zincir kırıldı mı, bu cihazda (ya da başka cihazda) görüldü mü, o an sahnede ne vardı?

import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';

import { useGame } from '@/hooks/use-game';
import { useCharacters } from '@/lib/characters';
import { purchaseDays } from '@/lib/game-state';
import { useTimeStore } from '@/lib/app-time';
import { useSyncStatus } from '@/lib/sync';
import { BASE_FIGURES, type BaseFigure } from '@/shared/figures';
import { inventoryOf } from '@/shared/loss';
import { loadoutOf, type MarketItem, type Slot } from '@/shared/market';
import { equippedItems, placedList, seenLosses } from '@/shared/settings';
import { clearEquipped, markLossSeen, useSettings } from '@/store/settings-store';

export interface LossEvent {
  day: string;
  /** Kırılma anında takılı olanlar */
  worn: Partial<Record<Slot, MarketItem>>;
  /** Zincire yerleştirilmiş temel figürler */
  placed: BaseFigure[];
  /** Düşen ürün sayısı */
  count: number;
  coins: number;
}

/** Simülasyonda görülenler yalnızca bellekte kalır. */
const useSeenInSim = create<{ days: string[] }>(() => ({ days: [] }));

/** Kırılma animasyonu bitti (davet kartı açık): halka artık kırık görünür. */
const useBrokenUi = create<{ day: string }>(() => ({ day: '' }));
export const showBroken = (day: string) => useBrokenUi.setState({ day });

/** Zincir şu an kırık mı görünüyor? (animasyon görülmeden halka sağlam durur) */
export function useChainShown(): { broken: boolean; loss: string | undefined } {
  const { chain, loss } = useGame();
  const entries = useSettings((s) => s.entries);
  const simulated = useTimeStore((s) => s.offsetMs !== 0);
  const inSim = useSeenInSim((s) => s.days);
  const shown = useBrokenUi((s) => s.day);
  const seen = !!loss && (shown === loss || (simulated ? inSim : seenLosses(entries)).includes(loss));
  return { broken: chain === 'kirik' && seen, loss };
}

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
    return { day: loss, worn: loadoutOf(equippedItems(entries), had, items, loss), placed: BASE_FIGURES.filter((f) => placedList(entries).some((p) => p.id === f.id && p.on)), count: Object.keys(had).length, coins };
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
