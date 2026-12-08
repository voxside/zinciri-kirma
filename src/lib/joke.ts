// Hızlı tamamlama şakasının durumu (yalnızca bu oturum; kaydedilmez). Kural: src/shared/joke.ts

import { create } from 'zustand';

import { shouldJoke } from '@/shared/joke';

interface JokeState {
  /** Son tamamlama anı (gerçek saat) */
  last: number | null;
  /** Son gösterim anı */
  shownAt: number | null;
  /** Gösterilmeyi bekleyen balon (her tetikte artar) */
  pending: number;
}

export const useJoke = create<JokeState>(() => ({ last: null, shownAt: null, pending: 0 }));

/** Bir görev tamamlandığında çağrılır. */
export function noteCompletion(now = Date.now()) {
  const s = useJoke.getState();
  if (shouldJoke(now, s.last, s.shownAt)) useJoke.setState({ last: now, shownAt: now, pending: s.pending + 1 });
  else useJoke.setState({ last: now });
}
