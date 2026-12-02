// Zincir kırıldı mı, animasyonu görüldü mü, ekranda şu an ne durmalı?

import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';

import { useGame } from '@/hooks/use-game';
import { useSimulated, useTimeStore } from '@/lib/app-time';
import { crackSeed, setCreative, useCreativeOn, useCreativeState } from '@/lib/creative';
import { useSyncStatus } from '@/lib/sync';
import { seenLosses } from '@/shared/settings';
import { clearEquipped, markLossSeen, useSettings } from '@/store/settings-store';

export interface LossEvent {
  id: string;
  /** Düşen ürün sayısı */
  count: number;
}

/** Kırılma animasyonu bitti (davet kartı açık): halka artık kırık görünür. */
const useBrokenUi = create<{ id: string }>(() => ({ id: '' }));

/** Sıfırlamanın animasyonu bekliyor mu? Test işaretinin kendisi animasyon oynatmaz (test sırasında oynamıştır). */
export function useLossPending(): boolean {
  const { cut } = useGame();
  const entries = useSettings((s) => s.entries);
  const simulated = useSimulated();
  const simSeen = useTimeStore((s) => s.simSeen);
  const shown = useBrokenUi((s) => s.id);
  const creative = useCreativeOn();
  const test = useCreativeState();
  if (creative) return test.breaking && test.chain !== 'kirik';
  if (!cut || cut.source === 'test' || shown === cut.id) return false;
  return !(simulated ? simSeen : seenLosses(entries)).includes(cut.id);
}

/** Zincir şu an kırık mı görünüyor? (animasyon görülmeden halka sağlam durur) */
export function useChainShown(): { broken: boolean; loss: string | undefined } {
  const { chain, loss } = useGame();
  const pending = useLossPending();
  return { broken: chain === 'kirik' && !pending, loss };
}

/** Oturum yoksa ya da bağlantı kurulamıyorsa bu kadar beklenir. */
const WAIT_MS = 5000;

/**
 * Öteki cihazın son kaydı gelmeden karar verilmez: orada gün tamamlanmış olabilir. İlk eşitlemenin bitmesi (ya da
 * bağlantı olmadığının anlaşılması) beklenir. Zaman Testinde beklenmez.
 */
function useSettled(): boolean {
  const { status, lastSyncedAt } = useSyncStatus();
  const simulated = useSimulated();
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setWaited(true), WAIT_MS);
    return () => clearTimeout(id);
  }, []);
  return simulated || !!lastSyncedAt || status === 'off' || status === 'paused' || status === 'error' || (waited && status === 'signed_out');
}

export function useLoss(): { event: LossEvent | null; over: () => void; done: () => void } {
  const game = useGame();
  const entries = useSettings((s) => s.entries);
  const simulated = useSimulated();
  const simSeen = useTimeStore((s) => s.simSeen);
  const settled = useSettled();
  const { cut } = game;
  // Davet kartı kapatılana dek olay açıktır (animasyon bitince halka kırık görünse de).
  const creative = useCreativeOn();
  const test = useCreativeState();
  const open = !creative && !!cut && cut.source === 'gun' && settled && !(simulated ? simSeen : seenLosses(entries)).includes(cut.id);
  const id = creative ? (test.breaking ? crackSeed(test) : undefined) : open ? cut.id : undefined;
  const count = Object.keys(game.before.inventory).length;
  const event = useMemo<LossEvent | null>(() => (id ? { id, count } : null), [id, count]);
  return {
    event,
    over: () => {
      if (!id) return;
      // Gerçek moddaki gibi: düşen figürler (yoldaş, çerçeve, temel figürler) sahneye geri gelmez.
      if (creative) return setCreative({ chain: 'kirik', worn: {}, placed: [] });
      useBrokenUi.setState({ id });
      clearEquipped();
    },
    done: () => {
      if (!id) return;
      if (creative) return setCreative({ breaking: false });
      if (simulated) useTimeStore.setState((s) => ({ simSeen: [...s.simSeen, id] }));
      else markLossSeen(id);
    },
  };
}
