// Görev özetini /api/summary'ye gönderir (oradan JSONBin'e). JSONBin anahtarı burada yoktur; yalnızca sunucudadır.
// Her başarılı eşitlemeden ve brifing yenilenmesinden sonra çağrılır; özet değişmediyse istek atılmaz. Hatalar uygulamayı etkilemez.

import { Platform } from 'react-native';

import { isTimeTraveling } from '@/lib/app-time';
import { useBriefStore } from '@/lib/brief';
import { computeDay, computeStreak } from '@/lib/chain';
import { useCharacters } from '@/lib/characters';
import { gameState, resetsOf } from '@/lib/game-state';
import { sortTasks } from '@/lib/order';
import { supabase } from '@/lib/supabase';
import { counts } from '@/shared/loss';
import { loadoutOf, seriesCount } from '@/shared/market';
import { MAIN_CATS, TAG_LABEL } from '@/shared/figures';
import { customTimer, equippedItems } from '@/shared/settings';
import { buildSummary, nearestDeadline, spokenBrief } from '@/shared/summary';
import { useAppStore } from '@/store/app-store';
import { useSettings } from '@/store/settings-store';

/** Başarısız gönderimden sonra aynı özet bu süre boyunca yeniden denenmez. */
const RETRY_MS = 5 * 60_000;

let sent = '';
let failed = { body: '', at: 0 };
let busy = false;
let again = false;

export function resetSummary() {
  sent = '';
  failed = { body: '', at: 0 };
}

function currentSummary() {
  const s = useAppStore.getState();
  const todayTasks = s.tasks.filter((t) => t.planDate === s.today);
  const progress = computeDay(todayTasks, !!s.mvdByDay[s.today]);
  const b = useBriefStore.getState();
  const brief = b.day === s.today ? spokenBrief(b.brief) : '';
  const { entries } = useSettings.getState();
  const { items } = useCharacters.getState();
  const cut = resetsOf(s.chainDays, s.today, entries).at(-1);
  const streak = computeStreak((d) => (counts(d, cut) ? s.chainDays[d]?.status : undefined), s.today, progress.status);
  const done = todayTasks.filter((t) => t.status === 'done').map((t) => t.title);
  const game = gameState({ chainDays: s.chainDays, today: s.today, progress, done, entries, items, interests: s.interests, sessions: s.interestSessions });
  const stars = seriesCount(game.inventory, 'prestij');
  const cat = MAIN_CATS.find((c) => c.id === game.cat) ?? MAIN_CATS[0];
  const owned = items.filter((x) => !x.daily && !x.series && game.inventory[x.id]);
  const figures = [...owned.filter((x) => x.mult), ...game.placed.map((f) => ({ name: f.name, mult: 1, tag: f.tag }))];
  return buildSummary(streak, brief, sortTasks(s.tasks, s.rules), s.today, {
    balance: game.coins,
    character: loadoutOf(equippedItems(entries), game.inventory, items, s.today).character?.name ?? cat.name,
    inventory: [...owned.map((x) => x.name), ...(stars ? [`Prestij yıldızı ×${stars}`] : [])],
    activeMainCat: cat.sex,
    repairedChainStatus: game.chain,
    characterMultipliers: Object.fromEntries(figures.map((x) => [x.name, x.mult ?? 1])),
    characterInterestTags: Object.fromEntries(figures.filter((x) => x.tag).map((x) => [x.name, TAG_LABEL[x.tag ?? ''] ?? ''])),
    customTimerMinutes: customTimer(entries),
    deadlineDate: nearestDeadline(s.tasks, s.today),
  });
}

export async function pushSummary(): Promise<void> {
  if (busy) {
    again = true;
    return;
  }
  busy = true;
  let body = '';
  try {
    const base = process.env.EXPO_PUBLIC_API_URL ?? '';
    // Zaman simülasyonundaki test verisi dışarı gitmesin.
    if (!supabase || isTimeTraveling() || (Platform.OS !== 'web' && !base)) return;
    // Brifing yüklenirken gönderme: eski ya da boş metin yazılmasın. Yükleme bitince yeniden çağrılır.
    if (useBriefStore.getState().loading) return;
    body = JSON.stringify(currentSummary());
    if (body === sent || (body === failed.body && Date.now() - failed.at < RETRY_MS)) return;
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const res = await fetch(`${base}/api/summary`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
      body,
    });
    if (!res.ok) throw new Error(`summary ${res.status}`);
    sent = body;
  } catch {
    failed = { body, at: Date.now() };
  } finally {
    busy = false;
  }
  // Gönderim sürerken bir şey değiştiyse güncelini de gönder.
  if (again) {
    again = false;
    await pushSummary();
  }
}
