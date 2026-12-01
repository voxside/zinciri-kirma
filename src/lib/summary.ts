// Görev özetini /api/summary'ye gönderir (oradan JSONBin'e). JSONBin anahtarı burada yoktur; yalnızca sunucudadır.
// Her başarılı eşitlemeden sonra çağrılır; özet değişmediyse istek atılmaz. Hatalar uygulamayı etkilemez.

import { Platform } from 'react-native';

import { isTimeTraveling } from '@/lib/app-time';
import { computeDay, computeStreak } from '@/lib/chain';
import { sortTasks } from '@/lib/order';
import { supabase } from '@/lib/supabase';
import { buildSummary } from '@/shared/summary';
import { useAppStore } from '@/store/app-store';

/** Başarısız gönderimden sonra aynı özet bu süre boyunca yeniden denenmez. */
const RETRY_MS = 5 * 60_000;

let sent = '';
let failed = { body: '', at: 0 };
let busy = false;

export function resetSummary() {
  sent = '';
  failed = { body: '', at: 0 };
}

function currentSummary() {
  const s = useAppStore.getState();
  const progress = computeDay(
    s.tasks.filter((t) => t.planDate === s.today),
    !!s.mvdByDay[s.today],
  );
  const streak = computeStreak((d) => s.chainDays[d]?.status, s.today, progress.status);
  return buildSummary(streak, sortTasks(s.tasks, s.rules), s.today);
}

export async function pushSummary(): Promise<void> {
  if (busy) return;
  busy = true;
  let body = '';
  try {
    const base = process.env.EXPO_PUBLIC_API_URL ?? '';
    // Zaman simülasyonundaki test verisi dışarı gitmesin.
    if (!supabase || isTimeTraveling() || (Platform.OS !== 'web' && !base)) return;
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
}
