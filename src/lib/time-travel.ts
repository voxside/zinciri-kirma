// Zaman Test Paneli eylemleri. Simülasyon başlarken görev/zincir verisinin yedeği alınır; "Gerçek Saate Dön" onu geri
// yükler. Test bir KIRILMA ürettiyse sıfırlama kalıcıdır: gerçek güne "reset:" işareti yazılır (localStorage + Supabase),
// yenileme ya da eşitleme eski seviye/para/figürü geri getiremez. İşaret panelden geri alınabilir.

import { computeDay } from '@/lib/chain';
import { useCharacters } from '@/lib/characters';
import { resetsOf, todayBaseline } from '@/lib/game-state';
import { resetMarks } from '@/shared/settings';
import { PERSISTED_KEYS, useAppStore } from '@/store/app-store';
import { cancelReset, useSettings, writeReset } from '@/store/settings-store';
import { getCurrentAppTime, holdBackup, realNowIso, useTimeStore } from './app-time';
import { exitCreative } from './creative';
import { dayKey } from './date';

const HOUR = 3_600_000;
export const TIME_STEPS = { minusHour: -HOUR, plusHour: HOUR, plus6Hours: 6 * HOUR, plusDay: 24 * HOUR, plusTwoWeeks: 14 * 24 * HOUR };

function takeSnapshot(): string {
  const s = useAppStore.getState();
  return JSON.stringify(Object.fromEntries(PERSISTED_KEYS.map((k) => [k, s[k]])));
}

const lastReset = () => {
  const s = useAppStore.getState();
  return resetsOf(s.chainDays, s.today, useSettings.getState().entries).at(-1);
};

/** Yedek yazılamadı (depolama dolu): simülasyon başlamadı, hiçbir veri değişmedi. */
export class BackupFullError extends Error {
  constructor() {
    super('Cihazda yedek için yer kalmadı, test başlatılmadı. Verin değişmedi.');
  }
}

/** Saati değiştirir. Bu adım zinciri kırdıysa true döner. Yedek yazılamazsa BackupFullError (hiçbir şey değişmez). */
export function travelTo(target: Date): boolean {
  const t = useTimeStore.getState();
  const snapshot = t.snapshot ?? takeSnapshot();
  if (!t.snapshot && !holdBackup('snapshot', snapshot)) throw new BackupFullError();
  const startedAt = t.snapshot && t.startedAt ? t.startedAt : realNowIso();
  const before = lastReset()?.id;
  const offsetMs = target.getTime() - Date.now();
  useTimeStore.setState({ offsetMs, snapshot, startedAt, tick: Date.now() });
  useAppStore.getState().rollover();
  const after = lastReset();
  // Simülasyonun kırdığı gün her zaman gerçek bugün ya da sonrasıdır. Daha eski bir kırılma (geri gidip dönünce yeniden
  // görünen gerçek, onarılmış kırılma) yeni sayılıp işaret yazılmasın.
  const broke = !!after && after.source === 'gun' && after.id !== before && after.day >= dayKey(new Date());
  // Yaratıcı Mod'da hiçbir şey gerçek hesaba yazılmaz.
  if (broke && !useTimeStore.getState().creative) persistReset(snapshot, startedAt);
  return broke;
}

/** Testin ürettiği sıfırlamayı gerçek güne yazar (aynı test oturumunda bir kez). */
function persistReset(snapshot: string, startedAt: string) {
  const real = dayKey(new Date());
  const { entries } = useSettings.getState();
  if (resetMarks(entries).some((m) => m.at >= startedAt)) return;
  const s = JSON.parse(snapshot) as Pick<ReturnType<typeof useAppStore.getState>, 'tasks' | 'mvdByDay' | 'interests' | 'interestSessions'>;
  const todayTasks = s.tasks.filter((x) => x.planDate === real);
  const progress = computeDay(todayTasks, !!s.mvdByDay[real]);
  const base = todayBaseline({
    today: real,
    progress,
    done: todayTasks.filter((x) => x.status === 'done').map((x) => x.title),
    items: useCharacters.getState().items,
    interests: s.interests,
    sessions: s.interestSessions,
  });
  writeReset(real, base.xp, base.coins);
}

/** Geçerli (geri alınmamış) test işaretleri */
export const activeMarks = () => resetMarks(useSettings.getState().entries);
/** Yalnızca en son test işaretini geri alır: haftalar önceki sıfırlamalar (ve onlardan önceki eski kazanç) geri gelmez. */
export function undoTestReset() {
  const last = [...activeMarks()].sort((x, y) => Date.parse(x.at) - Date.parse(y.at)).at(-1);
  if (last) cancelReset(last.day);
}

export const shiftTime = (ms: number) => travelTo(new Date(getCurrentAppTime().getTime() + ms));

/** Simüle edilen günün belirli bir saatine git (örn. 10:00, 21:30). */
export function setClock(hours: number, minutes: number) {
  const d = getCurrentAppTime();
  d.setHours(hours, minutes, 0, 0);
  travelTo(d);
}

/** Gerçek saate dön: görev ve zincir verisi geri yüklenir (kırılmanın sıfırlaması işaretle kalır). */
export function returnToRealTime() {
  exitCreative();
  const { snapshot } = useTimeStore.getState();
  if (snapshot) useAppStore.setState(JSON.parse(snapshot));
  useTimeStore.setState({ offsetMs: 0, snapshot: null, startedAt: null, simSeen: [], simRepairs: [], tick: Date.now() });
  useAppStore.getState().rollover();
}
