// İlk kurulumun hangi adımları gösterileceği. Bağımlılıksız. Testler: tests/onboarding.test.mjs

export type OnboardStep = 'welcome' | 'name' | 'character' | 'wake' | 'sleep' | 'interests' | 'routine' | 'task' | 'rule';

export interface OnboardInput {
  /** İlk kurulum daha önce bitti (hesapla eşitlenir) */
  setupDone: boolean;
  /** Hesapta zaten görev, rutin, zincir günü ya da ilgi alanı var (eski kullanıcı) */
  hasData: boolean;
  /** Kayıtlı ad */
  name: string;
}

/**
 * Yeni hesap: bütün adımlar (ad kayıtta yazılmadıysa ad adımı da). Verisi olan eski hesap kurulumu görmez; adı yoksa
 * yalnızca ad sorulur (ad zorunlu). Boş liste: uygulamaya geç.
 */
export function onboardSteps({ setupDone, hasData, name }: OnboardInput): OnboardStep[] {
  const needName = name.trim().length === 0;
  if (!setupDone && !hasData) {
    return ['welcome', ...(needName ? (['name'] as const) : []), 'character', 'wake', 'sleep', 'interests', 'routine', 'task', 'rule'];
  }
  return needName ? ['name'] : [];
}

/**
 * Zincir kuralı ekranının metni. Uygulamadaki gerçek kurala uyar (src/shared/day-plan.ts flexStatus,
 * src/shared/loss.ts): haftada bir esneme günü var; aynı hafta ikinci kez görevler bitmezse zincir kırılır ve seviye,
 * TP, Halka ile markette alınanlar sıfırlanır.
 */
export const CHAIN_RULE_TEXT = [
  'Her gün görevlerini bitirdikçe halkan dolar, zincirin uzar ve su dünyan canlanır.',
  'Haftada bir gün kaçırma hakkın var. Aynı hafta bir günden fazla görevlerini yapmazsan zincir kırılır: sen ve su canlıların susuz kalırsınız ve bütün birikimlerini (seviye, TP, Halka ve markette aldıkların) kaybedersin.',
];
