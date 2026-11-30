import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { mentorSignals, type WeekProgress, weekProgress, weekStart } from '@/shared/interests';
import { useAppStore } from '@/store/app-store';
import type { Interest } from '@/types/models';

export interface InterestWeek {
  interest: Interest;
  week: WeekProgress;
}

/** Silinmemiş ilgi alanları ve bu haftaki ilerlemeleri. */
export function useInterestWeeks(): InterestWeek[] {
  const interests = useAppStore((s) => s.interests);
  const sessions = useAppStore((s) => s.interestSessions);
  const today = useAppStore((s) => s.today);
  return useMemo(
    () =>
      interests
        .filter((i) => !i.deletedAt)
        .map((interest) => ({ interest, week: weekProgress(interest, sessions, weekStart(today), today) })),
    [interests, sessions, today],
  );
}

/** Rotadan sapma işaretleri. */
export function useMentorSignals() {
  const interests = useAppStore((s) => s.interests);
  const sessions = useAppStore((s) => s.interestSessions);
  const today = useAppStore((s) => s.today);
  return useMemo(() => mentorSignals(interests.filter((i) => !i.deletedAt), sessions, today), [interests, sessions, today]);
}

/** Kronometre çalışırken geçen saniye; çalışmıyorsa null. */
export function useTimerSeconds(interestId: string): number | null {
  const timer = useAppStore((s) => (s.interestTimer?.interestId === interestId ? s.interestTimer : null));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!timer) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    const sub = AppState.addEventListener('change', (st) => st === 'active' && tick());
    return () => {
      clearTimeout(first);
      clearInterval(id);
      sub.remove();
    };
  }, [timer]);
  return timer ? Math.max(0, Math.floor((now - timer.startedAt) / 1000)) : null;
}
