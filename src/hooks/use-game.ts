// Seviye, Halka bakiyesi, envanter, figür çarpanı ve zincir onarımı. Hiçbiri saklanmaz, hesaplanır (src/lib/game-state.ts).

import { useMemo } from 'react';

import { useToday } from '@/hooks/use-day';
import { useSimulated, useTimeStore } from '@/lib/app-time';
import { useCharacters } from '@/lib/characters';
import { type Game, type GameInput, gameState } from '@/lib/game-state';
import { crackSeed, useCreativeOn, useCreativeState } from '@/lib/creative';
import { BASE_FIGURES, boostOf } from '@/shared/figures';
import { type Chest, xpForLevel } from '@/shared/game';
import { dailyId } from '@/shared/market';
import { useAppStore } from '@/store/app-store';
import { useSettings } from '@/store/settings-store';

// Aynı veriyle bir kez hesaplanır; onlarca bileşen aynı sonucu paylaşır.
let last: { key: unknown[]; value: Game } | null = null;
function shared(input: GameInput): Game {
  const { progress, done, ...refs } = input;
  const key = [...Object.values(refs), progress.status, progress.earnedPoints, progress.targetPoints, done.join('|')];
  if (!last || last.key.length !== key.length || last.key.some((k, i) => k !== key[i])) last = { key, value: gameState(input) };
  return last.value;
}

const NONE: string[] = [];

export function useGame() {
  const { today, todayTasks, progress, chainDays } = useToday();
  const entries = useSettings((s) => s.entries);
  const items = useCharacters((s) => s.items);
  const interests = useAppStore((s) => s.interests);
  const sessions = useAppStore((s) => s.interestSessions);
  const simRepairs = useTimeStore((s) => s.simRepairs);
  const testStart = useTimeStore((s) => s.startedAt);
  // Zaman simülasyonunda sandık açılmaz: deneme, gerçek hesaba yazılmasın.
  const simulated = useSimulated();
  const creative = useCreativeOn();
  const c = useCreativeState();
  return useMemo(() => {
    const done = todayTasks.filter((x) => x.status === 'done').map((x) => x.title);
    const g = shared({ chainDays, today, progress, done, entries, items, interests, sessions, simRepairs: simulated ? simRepairs : NONE, testStart });
    const pending: Chest[] = simulated ? [] : g.chests;
    if (!creative) return { ...g, pending };
    // Yaratıcı Mod: hesap aynı kalır, yalnızca gösterilen değerler değişir.
    const inventory = Object.fromEntries(items.filter((i) => !i.series && (!i.daily || c.worn[i.slot] === i.id)).map((i) => [i.daily ? dailyId(i.id, today) : i.id, 1]));
    const placed = c.chain === 'kirik' ? [] : c.placed.map((id) => BASE_FIGURES.find((f) => f.id === id)).filter((f) => f !== undefined);
    const figure = boostOf({ character: c.worn.character ?? '', companion: c.worn.companion ?? '', placed: c.placed }, items);
    return {
      ...g,
      pending,
      coins: c.coins,
      level: c.level,
      into: 0,
      need: xpForLevel(c.level),
      chain: c.chain,
      loss: crackSeed(c),
      repairCost: 0,
      cat: c.cat,
      inventory,
      placed,
      figure,
      before: { inventory, placed },
    };
  }, [chainDays, today, todayTasks, progress, entries, items, interests, sessions, simulated, simRepairs, testStart, creative, c]);
}
