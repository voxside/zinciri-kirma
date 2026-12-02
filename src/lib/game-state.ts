// Oyun durumu tek yerden: seviye, Halka bakiyesi, envanter, figür çarpanı, sıfırlama ve onarım.
// Kancalar, Zaman Testi ve JSONBin özeti aynı hesabı kullanır; hiçbir sonuç saklanmaz (src/shared/loss.ts).

import { dayStamp } from '@/lib/date';
import { economyOf, type EcoDay, ECONOMY_START } from '@/shared/economy';
import { BASE_FIGURES, boostOf, catOf, chainState, figuresOn, repairCost, studyOf, taskBoost } from '@/shared/figures';
import { chestCoins, chests, dayXp, levelOf, totalXp } from '@/shared/game';
import { counts, inventoryOf, lossEvents, nextDay, type Purchase, type ResetPoint, resetPoints, spentSince } from '@/shared/loss';
import type { MarketItem } from '@/shared/market';
import { assignPets, speciesFor } from '@/shared/pets';
import { equippedItems, figureList, openedChests, petChoices, placedList, purchaseList, repairList, resetMarks, type SettingsMap } from '@/shared/settings';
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
  /** Simülasyonda yapılan onarımlar */
  simRepairs?: readonly string[];
  /** Zaman Testi ne zaman başladı (ISO); bu testin kendi işareti "kırılmadan önceki sahne"yi kesmesin */
  testStart?: string | null;
}

export const purchaseTimes = (entries: SettingsMap): Purchase[] => purchaseList(entries).map((p) => ({ key: p.key, price: p.price, at: Date.parse(p.at) }));

/** Sıfırlama noktaları (eskiden yeniye). Seri, seviye, bakiye ve envanter için tek kaynak. */
export function resetsOf(chainDays: Record<string, ChainDay>, today: string, entries: SettingsMap): ResetPoint[] {
  return resetPoints(lossEvents(chainDays, today), resetMarks(entries), (day) => Date.parse(dayStamp(nextDay(day))));
}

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

const ZERO: LiveDay = { status: 'in_progress', earnedPoints: 0, targetPoints: 0 };

export function gameState({ chainDays, today, progress, done, entries, items, interests, sessions, simRepairs = [], testStart = null }: GameInput) {
  const resets = resetsOf(chainDays, today, entries);
  const cut = resets.at(-1);
  const prevCut = resets.slice(0, -1).filter((r) => !(testStart && r.source === 'test' && r.at >= Date.parse(testStart))).at(-1);
  const worth = Object.fromEntries(Object.entries(chainDays).filter(([day]) => counts(day, cut)));
  // Test işaretinin günü (bugün ya da kapanmış) sayılır, işaretten önce kazanılan düşülür; işaret ileri bir gündeyse bugün hiç sayılmaz.
  const gone = !!cut && today < cut.day;
  const marked = !!cut && cut.source === 'test' && today >= cut.day;
  const now = gone ? ZERO : progress;

  const xp = Math.max(0, totalXp(worth, today, now) - (marked ? cut.xp : 0));
  const lv = levelOf(xp);
  const list = chests(worth, today, now).filter((c) => counts(c.day, cut));
  const opened = new Set(openedChests(entries));

  const from = cut?.at;
  const fresh = <T extends { at: string }>(rows: T[]) => rows.filter((x) => from === undefined || Date.parse(x.at) >= from);
  const paid = fresh(repairList(entries));
  const state = chainState(cut?.id, [...paid.map((p) => p.day), ...simRepairs]);

  // Figür kazancı gün gün: o gün takılı olan figürler geçerlidir.
  const records = Object.fromEntries(fresh(figureList(entries)).map((r) => [r.day, r.v]));
  const kinds = assignPets(interests, petChoices(entries));
  const study = new Map<string, { minutes: number; tag: string | null }[]>();
  for (const s of sessions) {
    if (s.deletedAt || s.day < ECONOMY_START || s.day > today || gone) continue;
    study.set(s.day, [...(study.get(s.day) ?? []), { minutes: s.minutes, tag: kinds[s.interestId]?.species ?? null }]);
  }
  const eco = (day: string, d: LiveDay, titles: readonly string[]): EcoDay => {
    const base: EcoDay = { status: d.status, earnedPoints: d.earnedPoints, targetPoints: d.targetPoints, done: titles.length };
    if (day < ECONOMY_START) return base;
    const boost = boostOf(figuresOn(records, day, []), items);
    const s = studyOf(boost, study.get(day) ?? []);
    return { ...base, boost: taskBoost(boost, titles.map(tagOf)), study: s.units, studyBoost: s.boost };
  };
  const days: Record<string, EcoDay> = {};
  for (const [day, d] of Object.entries(worth)) days[day] = eco(day, d, (d.snapshot?.done ?? []).map((x) => x.title));
  const live = eco(today, now, gone ? [] : done);
  const economy = economyOf(days, today, live);
  const minted = Math.max(0, economy.minted + chestCoins(list, opened) - (marked ? cut.coins : 0));

  const broken = state === 'kirik';
  const buys = purchaseTimes(entries);
  const spent = spentSince(buys, from) + paid.reduce((s, p) => s + p.price, 0);
  const placedAt = (a?: number, b?: number) =>
    BASE_FIGURES.filter((f) => placedList(entries).some((p) => p.id === f.id && p.on && (a === undefined || Date.parse(p.at) >= a) && (b === undefined || Date.parse(p.at) < b)));
  return {
    xp,
    level: lv.level,
    into: lv.into,
    need: lv.need,
    economy,
    live,
    minted,
    coins: Math.max(0, minted - spent),
    chests: list.filter((c) => !opened.has(c.day)),
    /** Geçerli sıfırlama noktası */
    cut,
    loss: cut?.id,
    chain: state,
    // Test işareti gün ortasında konur (kırık gün gibi bir gün önce değil): bedel aynı takvimle düşsün diye bir gün geriden sayılır.
    repairCost: broken && cut ? repairCost(cut.source === 'test' ? new Date(Date.parse(`${cut.day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10) : cut.day, today) : 0,
    inventory: inventoryOf(buys, from),
    cat: catOf(equippedItems(entries).cat),
    /** Zincirin içindeki temel figürler (kırılınca düşer, onarınca yeniden seçilir) */
    placed: broken ? [] : placedAt(from),
    figure: boostOf(figuresOn(records, today, []), items),
    /** Kırılmadan hemen önceki sahne: animasyon oynayana dek bu gösterilir */
    before: { inventory: inventoryOf(buys, prevCut?.at, from), placed: placedAt(prevCut?.at, from) },
  };
}
export type Game = ReturnType<typeof gameState>;

/** Sıfırdan başlanmış olsaydı bugünün kazancı: test işaretinin taban değeri. */
export function todayBaseline(input: Omit<GameInput, 'chainDays' | 'entries'>): { xp: number; coins: number } {
  const g = gameState({ ...input, chainDays: {}, entries: {} });
  return { xp: dayXp(input.progress), coins: g.economy.today.total };
}
