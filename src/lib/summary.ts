// Görev özetini /api/summary'ye gönderir (oradan JSONBin'e). JSONBin anahtarı burada yoktur; yalnızca sunucudadır.
// Her başarılı eşitlemeden ve brifing yenilenmesinden sonra çağrılır; özet değişmediyse istek atılmaz. Hatalar uygulamayı etkilemez.

import { Platform } from 'react-native';

import { isTimeTraveling } from '@/lib/app-time';
import { useBriefStore } from '@/lib/brief';
import { computeDay, computeStreak } from '@/lib/chain';
import { useCharacters } from '@/lib/characters';
import { gameState } from '@/lib/game-state';
import { sortTasks } from '@/lib/order';
import { supabase } from '@/lib/supabase';
import { loadoutOf, seriesCount } from '@/shared/market';
import { equippedItems } from '@/shared/settings';
import { buildSummary, spokenBrief } from '@/shared/summary';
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
  const streak = computeStreak((d) => s.chainDays[d]?.status, s.today, progress.status);
  const b = useBriefStore.getState();
  const brief = b.day === s.today ? spokenBrief(b.brief) : '';
  const { entries } = useSettings.getState();
  const { items } = useCharacters.getState();
  const game = gameState(s.chainDays, s.today, progress, todayTasks.filter((t) => t.status === 'done').length, entries);
  const stars = seriesCount(game.inventory, 'prestij');
  return buildSummary(streak, brief, sortTasks(s.tasks, s.rules), s.today, {
    balance: game.coins,
    character: loadoutOf(equippedItems(entries), game.inventory, items, s.today).character?.name ?? 'Kor',
    inventory: [...items.filter((x) => !x.daily && !x.series && game.inventory[x.id]).map((x) => x.name), ...(stars ? [`Prestij yıldızı ×${stars}`] : [])],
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
