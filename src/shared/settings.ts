// Kişisel ayarlar: her ayar kendi zaman damgasını taşır. İki cihaz farklı ayarları değiştirdiyse ikisi de korunur;
// aynı ayarda son yazan kazanır. Bağımlılıksız. Testler: tests/settings.test.mjs

export interface Entry {
  v: unknown;
  /** Son değişiklik (ISO, gerçek saat) */
  at: string;
}
export type SettingsMap = Record<string, Entry>;

export interface Prefs {
  /** Ana sayfada görünen ad (boş = gösterme) */
  name: string;
  themeMode: 'auto' | 'day' | 'night';
  /** Ana sahnenin çizimi */
  look: 'glass' | 'pixel';
  primary: string;
  accent: string;
  showBrief: boolean;
  showStreak: boolean;
  showNext: boolean;
  celebrations: boolean;
  /** Canlı arka plan (piksel dünya / cam görünümde bulut hareketi) */
  scenery: boolean;
  /** Koçun bildiği kişisel profil (kullanıcı yazar) */
  coachProfile: string;
  /** İlk açılış rehberi görüldü/atlandı */
  introDone: boolean;
  /** Oyun katmanının (seviye, TP, Halka) açıklaması görüldü */
  gameShown: boolean;
  /** Uyanma ve uyuma saati ("HH:MM"): su dünyasında Günaydın ve uyku bu saatlerde */
  wakeTime: string;
  sleepTime: string;
  /** İlk kurulum (saatler, ilk rutin, ilk görev, zincir kuralı) bitti */
  setupDone: boolean;
  /** Günlük su hedefi (ml): kenardaki su barı */
  waterGoal: number;
}

export const NAME_MAX = 24;
export const PROFILE_MAX = 1500;
export const DEFAULT_PREFS: Prefs = {
  name: '',
  themeMode: 'auto',
  look: 'glass',
  primary: 'turkuaz',
  accent: 'turuncu',
  showBrief: true,
  showStreak: true,
  showNext: true,
  celebrations: true,
  scenery: true,
  coachProfile: '',
  introDone: false,
  gameShown: false,
  wakeTime: '08:00',
  sleepTime: '23:00',
  setupDone: false,
  waterGoal: 2500,
};
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

const MVD = 'mvd:';
const PET = 'pet:';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const petKey = (interestId: string) => PET + interestId;
const CHEST = 'chest:';
export const chestKey = (day: string) => CHEST + day;
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const BUY = 'buy:';
const EQUIP = 'equip:';
/** Market kaydı: id, id@gün ya da id@sıra; kayıptan sonra alınanlarda ~kayıp günü */
const BUY_RE = /^[a-z0-9][a-z0-9-]{0,39}(@[0-9-]{1,10})?(~\d{4}-\d{2}-\d{2})?$/;
const TIMER = 'timer:last';
export const timerEntry = TIMER;
/** Son elle yazılan süre (dk) */
export const customTimer = (s: SettingsMap): number | null => (s[TIMER] ? (s[TIMER].v as number) : null);
const RESET = 'reset:';
/** Zaman Testi sıfırlama işareti: "TP|Halka"; boş = geri alındı */
const RESET_RE = /^(\d{1,7}\|\d{1,7})?$/;
export const resetEntry = (day: string) => RESET + day;
const REPAIR = 'repair:';
const PLACE = 'place:';
const FIG = 'fig:';
const FIG_RE = /^[a-z0-9-]{0,40}\|[a-z0-9-]{0,40}\|[a-z.-]{0,80}$/;
export const repairEntry = (day: string) => REPAIR + day;
export const placeEntry = (id: string) => PLACE + id;
export const figEntry = (day: string) => FIG + day;
const LOSS = 'loss:';
export const lossEntry = (day: string) => LOSS + day;
const SLOT_RE = /^[a-z]{3,12}$/;
const ITEM_RE = /^[a-z0-9-]{0,40}$/;
export const buyEntry = (key: string) => BUY + key;
export const equipEntry = (slot: string) => EQUIP + slot;
export const mvdKey = (day: string) => MVD + day;
const WATER = 'water:';
/** Su hedefi: 1–5 L arası, 250 ml adımlı (varsayılan 2,5 L) */
export const WATER_GOAL = { default: 2500, min: 1000, max: 5000, step: 250 } as const;
/** Bir günde yazılabilecek en çok su (ml) */
export const WATER_MAX_ML = 10_000;
export const validWater = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= WATER_MAX_ML;
export function clampWaterGoal(ml: number): number {
  if (!Number.isFinite(ml)) return WATER_GOAL.default;
  return Math.min(WATER_GOAL.max, Math.max(WATER_GOAL.min, Math.round(ml / WATER_GOAL.step) * WATER_GOAL.step));
}
/** Günün içilen suyu (ml) */
export const waterEntry = (day: string) => WATER + day;
export const waterOf = (s: SettingsMap, day: string): number => (validWater(s[WATER + day]?.v) ? (s[WATER + day].v as number) : 0);

/** Bilinmeyen/bozuk kayıtları atar (buluttan ya da diskten gelen veri güvenilmez kabul edilir). */
export function parseSettings(raw: unknown): SettingsMap {
  const out: SettingsMap = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, e] of Object.entries(raw as Record<string, unknown>)) {
    const entry = e as Partial<Entry> | null;
    if (!entry || typeof entry !== 'object' || typeof entry.at !== 'string' || Number.isNaN(Date.parse(entry.at))) continue;
    const known = Object.hasOwn(DEFAULT_PREFS, k)
      ? typeof entry.v === typeof DEFAULT_PREFS[k as keyof Prefs]
      : k === TIMER
        ? typeof entry.v === 'number' && Number.isInteger(entry.v) && entry.v >= 1 && entry.v <= 1440
      : k.startsWith(PET)
        ? UUID_RE.test(k.slice(PET.length)) && typeof entry.v === 'string'
        : k.startsWith(CHEST)
          ? isDay(k.slice(CHEST.length)) && entry.v === true
          : k.startsWith(RESET)
            ? isDay(k.slice(RESET.length)) && typeof entry.v === 'string' && RESET_RE.test(entry.v)
          : k.startsWith(REPAIR)
            ? /^(test-)?\d{4}-\d{2}-\d{2}$/.test(k.slice(REPAIR.length)) && typeof entry.v === 'number' && Number.isInteger(entry.v) && entry.v >= 0 && entry.v <= 1000
          : k.startsWith(PLACE)
            ? /^f-[a-z]{1,20}$/.test(k.slice(PLACE.length)) && typeof entry.v === 'boolean'
          : k.startsWith(FIG)
            ? isDay(k.slice(FIG.length)) && typeof entry.v === 'string' && FIG_RE.test(entry.v)
          : k.startsWith(BUY)
            ? BUY_RE.test(k.slice(BUY.length)) && typeof entry.v === 'number' && Number.isInteger(entry.v) && entry.v >= 0 && entry.v <= 1_000_000
            : k.startsWith(LOSS)
              ? isDay(k.slice(LOSS.length)) && entry.v === true
            : k.startsWith(EQUIP)
              ? SLOT_RE.test(k.slice(EQUIP.length)) && typeof entry.v === 'string' && ITEM_RE.test(entry.v)
              : k.startsWith(WATER)
                ? isDay(k.slice(WATER.length)) && validWater(entry.v)
              : k.startsWith(MVD) && isDay(k.slice(MVD.length)) && typeof entry.v === 'boolean';
    if (known) out[k] = { v: entry.v, at: entry.at };
  }
  return out;
}

export function mergeSettings(a: SettingsMap, b: SettingsMap): SettingsMap {
  const out = { ...a };
  for (const [k, e] of Object.entries(b)) {
    if (!out[k] || Date.parse(e.at) > Date.parse(out[k].at)) out[k] = e;
  }
  return out;
}

/** `local` içinde `remote`'ta olmayan ya da daha yeni bir kayıt var mı? */
export const hasNewer = (local: SettingsMap, remote: SettingsMap) =>
  Object.entries(local).some(([k, e]) => !remote[k] || Date.parse(e.at) > Date.parse(remote[k].at));

/** Eski günlerin zor gün işaretlerini ve su kayıtlarını atar; kapanmış günün modu zincir kaydında durur. */
export function pruneSettings(s: SettingsMap, oldestDay: string): SettingsMap {
  return Object.fromEntries(
    Object.entries(s).filter(([k]) => (k.startsWith(MVD) ? k.slice(MVD.length) >= oldestDay : k.startsWith(WATER) ? k.slice(WATER.length) >= oldestDay : true)),
  );
}

export function prefsOf(s: SettingsMap): Prefs {
  const p = { ...DEFAULT_PREFS } as Record<string, unknown>;
  for (const k of Object.keys(DEFAULT_PREFS)) if (s[k] && typeof s[k].v === typeof p[k]) p[k] = s[k].v;
  const prefs = p as unknown as Prefs;
  if (!['auto', 'day', 'night'].includes(prefs.themeMode)) prefs.themeMode = DEFAULT_PREFS.themeMode;
  // Tek sahne: kaldırılan "Klasik" ve "Piksel" görünümler (ya da bozuk değer) Cam'a döner.
  prefs.look = 'glass';
  prefs.name = prefs.name.slice(0, NAME_MAX);
  if (!HM.test(prefs.wakeTime)) prefs.wakeTime = DEFAULT_PREFS.wakeTime;
  if (!HM.test(prefs.sleepTime)) prefs.sleepTime = DEFAULT_PREFS.sleepTime;
  prefs.coachProfile = prefs.coachProfile.slice(0, PROFILE_MAX);
  prefs.waterGoal = clampWaterGoal(prefs.waterGoal);
  return prefs;
}

export function mvdDays(s: SettingsMap): Record<string, boolean> {
  return Object.fromEntries(
    Object.entries(s)
      .filter(([k]) => k.startsWith(MVD))
      .map(([k, e]) => [k.slice(MVD.length), e.v as boolean]),
  );
}

/** Elle seçilen petler: ilgi alanı → tür (bilinmeyen tür kullanan tarafta yok sayılır). */
export function petChoices(s: SettingsMap): Record<string, string> {
  return Object.fromEntries(
    Object.entries(s)
      .filter(([k]) => k.startsWith(PET))
      .map(([k, e]) => [k.slice(PET.length), e.v as string]),
  );
}

const pick = (s: SettingsMap, prefix: string) =>
  Object.entries(s)
    .filter(([k]) => k.startsWith(prefix))
    .map(([k, e]) => [k.slice(prefix.length), e.v] as const);
/** Satın alınanlar: kayıt anahtarı → ödenen Halka (0 = geri alındı). */
export const purchases = (s: SettingsMap) => Object.fromEntries(pick(s, BUY)) as Record<string, number>;
/** Satın alma kayıtları, zamanıyla. */
export const purchaseList = (s: SettingsMap) => Object.entries(s).filter(([k]) => k.startsWith(BUY)).map(([k, e]) => ({ key: k.slice(BUY.length), price: e.v as number, at: e.at }));
/** Kırılma animasyonu görülmüş kayıp günleri. */
export const seenLosses = (s: SettingsMap) => pick(s, LOSS).map(([k]) => k);
const rows = (s: SettingsMap, prefix: string) => Object.entries(s).filter(([k]) => k.startsWith(prefix)).map(([k, e]) => ({ day: k.slice(prefix.length), v: e.v, at: e.at }));
/** Ödenen onarımlar (day: sıfırlama noktasının kimliği) */
export const repairList = (s: SettingsMap) => rows(s, REPAIR).map((r) => ({ day: r.day, price: r.v as number, at: r.at }));
/** Geçerli Zaman Testi işaretleri (geri alınanlar hariç) */
export const resetMarks = (s: SettingsMap) =>
  rows(s, RESET)
    .filter((r) => r.v !== '')
    .map((r) => {
      const [xp, coins] = String(r.v).split('|').map(Number);
      return { day: r.day, at: r.at, xp, coins };
    });
/** Zincire yerleştirilen temel figürler, zamanıyla */
export const placedList = (s: SettingsMap) => Object.entries(s).filter(([k]) => k.startsWith(PLACE)).map(([k, e]) => ({ id: k.slice(PLACE.length), on: e.v as boolean, at: e.at }));
/** Gün → o gün geçerli figürler (src/shared/figures.ts) */
export const figureList = (s: SettingsMap) => rows(s, FIG).map((r) => ({ day: r.day, v: r.v as string, at: r.at }));
/** Takılı ürünler: yer → ürün (boş = çıkarıldı). */
export const equippedItems = (s: SettingsMap) => Object.fromEntries(pick(s, EQUIP)) as Record<string, string>;

/** Açılmış sandıkların günleri. */
export const openedChests = (s: SettingsMap): string[] =>
  Object.keys(s)
    .filter((k) => k.startsWith(CHEST))
    .map((k) => k.slice(CHEST.length));
