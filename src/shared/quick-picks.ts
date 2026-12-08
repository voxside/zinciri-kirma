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
  /** Projeler için toplam çalışma (saat) ve teslim (gün sonra) */
  hours?: number;
  dueInDays?: number;
}

/** İlk rutin önerileri (her gün tekrarlanır). İlk dördü ekleme panelinde de görünür. */
export const ROUTINE_PICKS: QuickPick[] = [
  { label: 'İş', title: 'İşe odaklan', emoji: '💼', color: '#7353D9', minutes: 60 },
  { label: 'Okul', title: 'Ders çalış', emoji: '🎒', color: '#F28C28', minutes: 45 },
  { label: 'Diş fırçalama', title: 'Dişlerini fırçala', emoji: '🪥', color: '#E8B500', minutes: 2 },
  { label: 'Su içme', title: 'Su iç', emoji: '💧', color: '#3B7BF0', minutes: 1 },
  { label: 'Çizim', title: '15 dk çizim yap', emoji: '✏️', color: '#C9416A', minutes: 15 },
  { label: 'Tasarım', title: 'Bir tasarım çalışması yap', emoji: '🎨', color: '#D2711C', minutes: 30 },
  { label: 'Koşu', title: 'Koşuya çık', emoji: '🏃', color: '#2B8A4E', minutes: 30 },
  { label: 'Yüzme', title: 'Yüzmeye git', emoji: '🏊', color: '#2F6FE0', minutes: 45 },
  { label: 'Yürüyüş', title: '20 dk yürü', emoji: '🚶', color: '#0EA5A0', minutes: 20 },
  { label: 'Müzik', title: 'Enstrüman çalış', emoji: '🎸', color: '#9B4DCA', minutes: 20 },
  { label: 'Yazılım', title: 'Kod yaz', emoji: '💻', color: '#3D5AFE', minutes: 45 },
  { label: 'Kitap', title: '20 sayfa oku', emoji: '📚', color: '#DB4D74', minutes: 20 },
  { label: 'Uyku', title: 'Ekranı kapat, uykuya hazırlan', emoji: '😴', color: '#5B5FC7', minutes: 15 },
  { label: 'Kendine bakım', title: 'Cilt bakımı yap', emoji: '🧴', color: '#E0679A', minutes: 10 },
  { label: 'Esneme', title: 'Sabah 10 dk esneme', emoji: '🧘', color: '#1E9E8F', minutes: 10 },
];

/** Bugün için tek seferlik görev önerileri. Aramalar yalnızca kendi sekmesinden (Aranacaklar) eklenir. */
export const TASK_PICKS: QuickPick[] = [
  { label: 'Yemek yapmak', title: 'Yemek yap', emoji: '🍳', color: '#F2704E' },
  { label: 'Yürüyüş', title: 'Yürüyüşe çık', emoji: '🚶', color: '#0EA5A0' },
  { label: 'Fotoğraf', title: 'Fotoğraf çek', emoji: '📷', color: '#7353D9' },
  { label: 'Kitap', title: 'Kitap oku', emoji: '📖', color: '#DB4D74' },
  { label: 'Günlük', title: 'Günlüğe yaz', emoji: '📓', color: '#E8B500' },
  { label: 'Oda düzeni', title: 'Odanı topla', emoji: '🧹', color: '#2B8A4E' },
  { label: 'Spor salonu', title: 'Spor salonuna git', emoji: '🏋️', color: '#D2711C' },
  { label: 'Fatura', title: 'Faturayı öde', emoji: '🧾', color: '#2F6FE0' },
];

/** İlk proje önerileri: toplam çalışma ve teslim günüyle; uygulama her güne bir çalışma oturumu planlar. */
export const PROJECT_PICKS: QuickPick[] = [
  { label: 'Portfolyo', title: 'Portfolyo hazırla', emoji: '🎨', color: '#D2711C', hours: 10, dueInDays: 14 },
  { label: 'Web sitesi', title: 'Kişisel web sitesi yap', emoji: '💻', color: '#3D5AFE', hours: 15, dueInDays: 21 },
  { label: 'Şarkı', title: 'Bir şarkı kaydet', emoji: '🎤', color: '#9B4DCA', hours: 6, dueInDays: 14 },
  { label: 'Sınav', title: 'Sınava hazırlan', emoji: '📝', color: '#F28C28', hours: 20, dueInDays: 30 },
  { label: '5 km koşu', title: '5 km koşmaya hazırlan', emoji: '🏃', color: '#2B8A4E', hours: 8, dueInDays: 28 },
  { label: 'Kitap bitir', title: 'Bir kitabı bitir', emoji: '📚', color: '#DB4D74', hours: 6, dueInDays: 14 },
];

/** İlgi alanı önerileri: her biri kendi su canlısını (pet) getirir (eşleşme: src/shared/pets.ts). */
export const INTEREST_PICKS: QuickPick[] = [
  { label: 'Tasarım', title: 'Tasarım', emoji: '🎨', color: '#D2711C' },
  { label: 'Çizim', title: 'Çizim', emoji: '✏️', color: '#C9416A' },
  { label: 'Spor', title: 'Spor', emoji: '⚽', color: '#2B8A4E' },
  { label: 'Yüzme', title: 'Yüzme', emoji: '🏊', color: '#2F6FE0' },
  { label: 'Koşu', title: 'Koşu', emoji: '🏃', color: '#1E9E8F' },
  { label: 'Müzik', title: 'Müzik', emoji: '🎸', color: '#9B4DCA' },
  { label: 'Yazılım', title: 'Yazılım', emoji: '💻', color: '#3D5AFE' },
  { label: 'Kitap', title: 'Kitap okuma', emoji: '📚', color: '#DB4D74' },
  { label: 'Dil', title: 'Dil öğrenme', emoji: '🗣️', color: '#E8B500' },
  { label: 'Mutfak', title: 'Yemek yapma', emoji: '🍳', color: '#F2704E' },
  { label: 'Doğa', title: 'Doğa ve fotoğraf', emoji: '🌿', color: '#5E9E3A' },
];
