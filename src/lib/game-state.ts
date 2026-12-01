// Oyun durumu tek yerden: seviye, Halka bakiyesi, envanter, figür çarpanı, kayıp ve onarım.
// Kancalar ve JSONBin özeti aynı hesabı kullanır.

import { dayKey } from '@/lib/date';
import { economyOf, type EcoDay, ECONOMY_START } from '@/shared/economy';
import { BASE_FIGURES, boostOf, catOf, chainState, figuresOn, repairCost, studyOf, taskBoost } from '@/shared/figures';
import { chestCoins, chests, levelOf, totalXp } from '@/shared/game';
import { inventoryOf, lossEvents, type Purchase } from '@/shared/loss';
import { balanceOf, type MarketItem } from '@/shared/market';
import { assignPets, speciesFor } from '@/shared/pets';
import { equippedItems, figureRecords, openedChests, petChoices, placedList, purchaseList, purchases, repairs, type SettingsMap } from '@/shared/settings';
import type { ChainDay, Interest, InterestSession } from '@/types/models';

interface LiveDay {
  status: string;
  earnedPoints: number;
  targetPoints: number;
}

export interface GameInput {
  chainDays: Record<string, ChainDay>;
  today: string;
  progress: LiveDay;
  /** Bugün biten görevlerin adları */
  done: readonly string[];
  entries: SettingsMap;
  items: readonly MarketItem[];
  interests: Interest[];
  sessions: InterestSession[];
  /** Simülasyonda yapılan onarımlar (yalnızca bellekte) */
  simRepairs?: readonly string[];
}

const localDay = (at: string) => dayKey(new Date(at));

export const purchaseDays = (entries: SettingsMap): Purchase[] => purchaseList(entries).map((p) => ({ key: p.key, price: p.price, day: localDay(p.at) }));

// Görev adından ilgi alanı etiketi; aynı ad bir kez çözülür.
const tagCache = new Map<string, string | null>();
export function tagOf(title: string): string | null {
  let t = tagCache.get(title);
  if (t === undefined) {
    if (tagCache.size > 3000) tagCache.clear();
    tagCache.set(title, (t = speciesFor(title, '')));
  }
  return t;
}

export function gameState({ chainDays, today, progress, done, entries, items, interests, sessions, simRepairs = [] }: GameInput) {
  const xp = totalXp(chainDays, today, progress);
  const lv = levelOf(xp);
  const list = chests(chainDays, today, progress);
  const opened = new Set(openedChests(entries));

  const events = lossEvents(chainDays, today);
  const losses = events.map((e) => e.day);
  const last = events.at(-1);
  const loss = last?.day;
  const paid = repairs(entries);
  const state = chainState(loss, [...Object.keys(paid), ...simRepairs]);

  // Figür kazancı gün gün: o gün takılı olan figürler geçerlidir.
  const records = figureRecords(entries);
  const kinds = assignPets(interests, petChoices(entries));
  const study = new Map<string, { minutes: number; tag: string | null }[]>();
  for (const s of sessions) {
    if (s.deletedAt || s.day < ECONOMY_START || s.day > today) continue;
    study.set(s.day, [...(study.get(s.day) ?? []), { minutes: s.minutes, tag: kinds[s.interestId]?.species ?? null }]);
  }
  const eco = (day: string, d: LiveDay, titles: readonly string[]): EcoDay => {
    const base: EcoDay = { status: d.status, earnedPoints: d.earnedPoints, targetPoints: d.targetPoints, done: titles.length };
    if (day < ECONOMY_START) return base;
    const boost = boostOf(figuresOn(records, day, losses), items);
    const s = studyOf(boost, study.get(day) ?? []);
    return { ...base, boost: taskBoost(boost, titles.map(tagOf)), study: s.units, studyBoost: s.boost };
  };
  const days: Record<string, EcoDay> = {};
  for (const [day, d] of Object.entries(chainDays)) days[day] = eco(day, d, (d.snapshot?.done ?? []).map((x) => x.title));
  const live = eco(today, progress, done);
  const economy = economyOf(days, today, live);
  const minted = economy.minted + chestCoins(list, opened);
  const spentRepair = Object.values(paid).reduce((a, b) => a + b, 0);

  const broken = state === 'kirik';
  return {
    xp,
    level: lv.level,
    into: lv.into,
    need: lv.need,
    economy,
    live,
    minted,
    coins: balanceOf(minted, purchases(entries), spentRepair),
    chests: list.filter((c) => !opened.has(c.day)),
    /** Son kayıp günü ve ondan önceki */
    loss,
    lossBefore: losses.at(-2),
    chain: state,
    repairCost: broken && last ? repairCost(last.day, last.streak, today) : 0,
    inventory: inventoryOf(purchaseDays(entries), loss),
    cat: catOf(equippedItems(entries).cat),
    /** Zincirin içindeki temel figürler (kırılınca düşer, onarınca yeniden seçilir) */
    placed: broken ? [] : BASE_FIGURES.filter((f) => placedList(entries).some((p) => p.id === f.id && p.on && (!loss || localDay(p.at) > loss))),
    figure: boostOf(figuresOn(records, today, losses), items),
  };
}
export type Game = ReturnType<typeof gameState>;
