// Kişisel ayarlar: cihazda saklanır, oturum açıksa hesapla eşitlenir (src/lib/sync.ts).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { isTimeTraveling, realNowIso, useSimulated } from '@/lib/app-time';
import { allowAction } from '@/lib/guest-guard';
import { dayKey } from '@/lib/date';
import { purchaseTimes, resetsOf } from '@/lib/game-state';
import { figuresText } from '@/shared/figures';
import { inventoryOf } from '@/shared/loss';
import { addMl } from '@/shared/water';
import { buyEntry, chestKey, customTimer, DEFAULT_PREFS, equipEntry, equippedItems, figEntry, lossEntry, mvdKey, parseSettings, petKey, placedList, placeEntry, type Prefs, prefsOf, repairEntry, resetEntry, type SettingsMap, timerEntry, WATER_MAX_ML, waterEntry, waterOf } from '@/shared/settings';
import type { ChainDay } from '@/types/models';

interface SettingsState {
  /** Ayarların eşitlendiği hesap; başka hesaba geçince ayarlar taşınmaz. */
  ownerId: string | null;
  entries: SettingsMap;
}

export const useSettings = create<SettingsState>()(
  persist((): SettingsState => ({ ownerId: null, entries: {} }), {
    name: 'zinciri-kirma/settings',
    storage: createJSONStorage(() => AsyncStorage),
    merge: (saved, current) => {
      const s = saved as Partial<SettingsState> | undefined;
      return { ...current, ownerId: s?.ownerId ?? null, entries: parseSettings(s?.entries) };
    },
  }),
);

export function setPrefs(patch: Partial<Prefs>) {
  const at = realNowIso();
  useSettings.setState((s) => ({
    entries: { ...s.entries, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, { v, at }])) },
  }));
}

/** Görünümü sıfırlar; koç profili kullanıcının yazdığı içeriktir, silinmez. Rehber bir daha çıkmaz. */
export const resetPrefs = () => {
  const { coachProfile: _keep, introDone: _seen, gameShown: _known, setupDone: _setup, wakeTime: _wake, sleepTime: _sleep, waterGoal: _water, ...look } = DEFAULT_PREFS;
  setPrefs(look);
};

/** Zaman simülasyonundaki su kayıtları yalnızca bellekte: gerçek günlere ve buluta yazılmaz. */
const useWaterSim = create<Record<string, number>>(() => ({}));

/** Günün içilen suyu (ml) */
export function useWater(day: string): number {
  const simulated = useSimulated();
  const real = useSettings((s) => waterOf(s.entries, day));
  const sim = useWaterSim((s) => s[day] ?? 0);
  return simulated ? sim : real;
}

/** Su ekle (eksi: geri al). Gün kendi kaydında durur, diğer cihazlara da gider. */
/** Su ekler ya da çıkarır; miktar gerçekten değiştiyse true (misafir kilidi, sınır ya da 0'ın altı değiştirmez). */
export function addWater(day: string, delta: number): boolean {
  if (isTimeTraveling()) {
    const cur = useWaterSim.getState()[day] ?? 0;
    const next = addMl(cur, delta, WATER_MAX_ML);
    useWaterSim.setState({ [day]: next });
    return next !== cur;
  }
  if (!allowAction()) return false;
  const cur = waterOf(useSettings.getState().entries, day);
  const next = addMl(cur, delta, WATER_MAX_ML);
  if (next === cur) return false;
  useSettings.setState((s) => ({ entries: { ...s.entries, [waterEntry(day)]: { v: next, at: realNowIso() } } }));
  return true;
}

/** Zor gün modu diğer cihazlara da gitsin. Zaman simülasyonundaki denemeler gitmez. */
export function recordMvd(day: string, on: boolean) {
  if (isTimeTraveling()) return;
  useSettings.setState((s) => ({ entries: { ...s.entries, [mvdKey(day)]: { v: on, at: realNowIso() } } }));
}

/** İlgi alanının petini elle seç. Zaman simülasyonundaki denemeler kaydedilmez. */
export function choosePet(interestId: string, species: string) {
  if (isTimeTraveling() || !allowAction()) return;
  useSettings.setState((s) => ({ entries: { ...s.entries, [petKey(interestId)]: { v: species, at: realNowIso() } } }));
}

/** Tam gün sandığını aç (kalıcı; diğer cihazlara da gider). */
export function openChest(day: string) {
  if (isTimeTraveling() || !allowAction()) return;
  useSettings.setState((s) => ({ entries: { ...s.entries, [chestKey(day)]: { v: true, at: realNowIso() } } }));
}

/** Zincir verisi (app-store kurar; döngüsel içe aktarma olmasın diye dışarıdan verilir). */
let chainSource: () => { chainDays: Record<string, ChainDay>; today: string } | null = () => null;
export const setChainSource = (fn: typeof chainSource) => {
  chainSource = fn;
};

/**
 * Takılı figürlerin günlük kaydı: kazanç çarpanı geçmişi buradan okunur. Yalnızca son sıfırlamadan sonra sahip olunan
 * figürler yazılır: sıfırlamada çıkarılmamış eski bir kayıt (test işareti, öteki cihaz) çarpanı geri getirmesin.
 */
function withFigures(entries: SettingsMap, at: string): SettingsMap {
  const src = chainSource();
  const cut = src ? resetsOf(src.chainDays, src.today, entries).at(-1)?.at : undefined;
  const owned = inventoryOf(purchaseTimes(entries), cut);
  const worn = equippedItems(entries);
  const mine = (id?: string) => (id && (owned[id] ?? 0) > 0 ? id : '');
  const placed = placedList(entries)
    .filter((p) => p.on && (cut === undefined || Date.parse(p.at) >= cut))
    .map((p) => p.id);
  return { ...entries, [figEntry(dayKey(new Date(at)))]: { v: figuresText({ character: mine(worn.character), companion: mine(worn.companion), placed }), at } };
}

/** user: kişinin kendi işlemi (misafirde kilitli); zincir kırılınca yapılan otomatik temizlik kilide takılmaz. */
function change(patch: (at: string) => SettingsMap, user = true) {
  if (isTimeTraveling() || (user && !allowAction())) return;
  const at = realNowIso();
  useSettings.setState((s) => ({ entries: withFigures({ ...s.entries, ...patch(at) }, at) }));
}

/** Market: öde ve (yeri varsa) hemen tak. Zaman simülasyonunda satın alınmaz. */
export const buyItem = (key: string, price: number, equip?: { slot: string; id: string }) =>
  change((at) => ({ [buyEntry(key)]: { v: price, at }, ...(equip ? { [equipEntry(equip.slot)]: { v: equip.id, at } } : {}) }));

/** Yere ürün tak; boş id çıkarır. */
export const equipItem = (slot: string, id: string) => change((at) => ({ [equipEntry(slot)]: { v: id, at } }));

/** Ana kedi (ücretsiz): alınmış post varsa çıkar ki seçilen kedi görünsün. */
export const chooseCat = (id: string, keepCoat = false) => change((at) => ({ [equipEntry('cat')]: { v: id, at }, ...(keepCoat ? {} : { [equipEntry('character')]: { v: '', at } }) }));

/** Temel figürü zincire koy / çıkar. */
export const placeFigure = (id: string, on: boolean) => change((at) => ({ [placeEntry(id)]: { v: on, at } }));

/** Onarımdan sonra kadroyu tek seferde kur. */
export const rebuildTeam = (cat: string, figures: readonly string[], all: readonly string[]) =>
  change((at) => ({ [equipEntry('cat')]: { v: cat, at }, ...Object.fromEntries(all.map((id) => [placeEntry(id), { v: figures.includes(id), at }])) }));

/** Zincir onarımı: bedel bir kez ödenir. */
export const payRepair = (day: string, cost: number) => change((at) => ({ [repairEntry(day)]: { v: cost, at } }));

/** Zincir kırıldı: takılı ne varsa çıkar (bakiye, ödemeler ve seçili kedi olduğu gibi kalır). */
export function clearEquipped() {
  const { entries } = useSettings.getState();
  const worn = Object.entries(entries).filter(([k, e]) => (k.startsWith('equip:') && k !== 'equip:cat' && e.v !== '') || (k.startsWith('place:') && e.v === true));
  if (worn.length) change((at) => Object.fromEntries(worn.map(([k, e]) => [k, { v: typeof e.v === 'boolean' ? false : '', at }])), false);
}

/** Zaman Testinde zincir kırıldı: sıfırlama gerçek güne yazılır (simülasyonda da). */
export function writeReset(day: string, xp: number, coins: number) {
  useSettings.setState((s) => ({ entries: { ...s.entries, [resetEntry(day)]: { v: `${xp}|${coins}`, at: realNowIso() } } }));
}
/** Test sıfırlamasını geri al: kayıtlar silinmediği için seviye, Halka ve figürler geri gelir. */
export function cancelReset(day: string) {
  useSettings.setState((s) => ({ entries: { ...s.entries, [resetEntry(day)]: { v: '', at: realNowIso() } } }));
}

/** Kırılma animasyonu görüldü (öteki cihazlarda yeniden oynamaz). */
export function markLossSeen(day: string) {
  if (isTimeTraveling()) return;
  useSettings.setState((s) => ({ entries: { ...s.entries, [lossEntry(day)]: { v: true, at: realNowIso() } } }));
}

export const customMinutes = customTimer;
/** Elle yazılan süre bir sonraki formda hazır çip olur. */
export function rememberMinutes(min: number) {
  if (isTimeTraveling() || customTimer(useSettings.getState().entries) === min) return;
  useSettings.setState((s) => ({ entries: { ...s.entries, [timerEntry]: { v: min, at: realNowIso() } } }));
}

export const getPrefs = (): Prefs => prefsOf(useSettings.getState().entries);

export function usePrefs(): Prefs {
  const entries = useSettings((s) => s.entries);
  return useMemo(() => prefsOf(entries), [entries]);
}
