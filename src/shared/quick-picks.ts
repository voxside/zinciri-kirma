// Hızlı seçim kısayolları: ilk kurulumda (onboarding) ve yeni rutin/görev eklerken dokunarak seçilen hazır başlıklar.
// Bağımlılıksız. Testler: tests/onboarding.test.mjs

export interface QuickPick {
  /** Kartta görünen kısa ad */
  label: string;
  /** Eklenecek görevin başlığı */
  title: string;
  emoji: string;
  /** Kartın vurgu rengi */
  color: string;
  /** Görevin düşeceği liste (yoksa açık olan liste) */
  list?: 'call';
  /** Rutinler için tahmini süre (dk) */
  minutes?: number;
}

/** İlk rutin önerileri (her gün tekrarlanır). */
export const ROUTINE_PICKS: QuickPick[] = [
  { label: 'İş', title: 'İşe odaklan', emoji: '💼', color: '#7353D9', minutes: 60 },
  { label: 'Okul', title: 'Ders çalış', emoji: '🎒', color: '#F28C28', minutes: 45 },
  { label: 'Diş fırçalama', title: 'Dişlerini fırçala', emoji: '🪥', color: '#E8B500', minutes: 2 },
  { label: 'Su içme', title: 'Su iç', emoji: '💧', color: '#3B7BF0', minutes: 1 },
];

/** Bugün için tek seferlik görev önerileri. */
export const TASK_PICKS: QuickPick[] = [
  { label: 'Yemek yapmak', title: 'Yemek yap', emoji: '🍳', color: '#F2704E' },
  { label: 'Yürüyüş', title: 'Yürüyüşe çık', emoji: '🚶', color: '#0EA5A0' },
  { label: 'Fotoğraf', title: 'Fotoğraf çek', emoji: '📷', color: '#7353D9' },
  { label: 'Kitap', title: 'Kitap oku', emoji: '📖', color: '#DB4D74' },
  { label: 'Birini aramak', title: 'Birini ara', emoji: '📞', color: '#3B7BF0', list: 'call' },
  { label: 'Günlük', title: 'Günlüğe yaz', emoji: '📓', color: '#E8B500' },
];
