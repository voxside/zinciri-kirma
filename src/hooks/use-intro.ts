// İlk açılış: yeni kullanıcı önce yalnızca halkayı ve görevlerini görür. Seviye, TP ve Halka ilk görev bitince açılır.
// Eski kullanıcıda (kapanmış günü olan) hep açıktır.

import { EXAMPLE_REF } from '@/shared/day-plan';
import { useAppStore } from '@/store/app-store';
import { usePrefs } from '@/store/settings-store';

export function useIntro() {
  const { introDone, gameShown } = usePrefs();
  const own = useAppStore((s) => s.tasks.some((x) => x.sourceRef !== EXAMPLE_REF) || Object.keys(s.chainDays).length > 0 || s.interests.length > 0);
  const history = useAppStore((s) => Object.values(s.chainDays).some((d) => d.status === 'full' || d.status === 'saved'));
  const anyDone = useAppStore((s) => s.tasks.some((x) => x.status === 'done'));
  return {
    /** Hoş geldin rehberi: hiç verisi olmayan ve rehberi görmemiş kişi */
    welcome: !introDone && !own,
    /** Oyun katmanı (seviye, TP, Halka, market) görünür mü */
    game: gameShown || history || anyDone,
    /** İlk görev yeni bitti: oyunun kısa açıklaması bir kez gösterilir */
    explain: !gameShown && !history && anyDone,
  };
}
