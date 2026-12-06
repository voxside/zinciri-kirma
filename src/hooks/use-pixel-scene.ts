// Ana sahne piksel mi çiziliyor? Piksel görünüm kaldırıldı: tek sahne (cam fanus ve sprite zincir) her cihazda çizilir,
// WebGL gerekmez. Kırılma ve onarım efektleri de hep cam çizilir. Eski piksel dosyaları testler için duruyor.

export function usePixelScene(): boolean {
  return false;
}
