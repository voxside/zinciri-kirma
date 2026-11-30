// Kutlama olayları. Yalnızca kullanıcının kendi eyleminden doğar (store eylemleri yayınlar);
// senkron, gün dönümü veya uygulamanın açılması kutlama tetiklemez.

import { create } from 'zustand';

import { haptic } from '@/lib/haptics';
import { getPrefs } from '@/store/settings-store';

/** task: tek görev · goal: proje %100 · saved: zor gün halkası kurtuldu · day: günün halkası doldu */
export type CelebrationKind = 'task' | 'goal' | 'saved' | 'day';

interface CelebrationState {
  seq: number;
  kind: CelebrationKind;
}

export const useCelebration = create<CelebrationState>(() => ({ seq: 0, kind: 'task' }));

export function celebrate(kind: CelebrationKind) {
  if (kind === 'task') haptic.complete();
  else haptic.success();
  if (!getPrefs().celebrations) return;
  useCelebration.setState((s) => ({ seq: s.seq + 1, kind }));
}
