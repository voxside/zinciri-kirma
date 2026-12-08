// Not resimleri: cihazda sıkıştırılmış JPEG (data URL) olarak notun içinde durur.
// Bulutta memory_items.file_path (mevcut metin sütunu) içinde JSON dizi olarak taşınır; yeni sütun/migration gerekmez.
// Bilinçli olarak bağımlılıksız. Testler: tests/note-images.test.mjs

/** Bir notta en çok kaç resim. */
export const MAX_NOTE_IMAGES = 4;
/** Sıkıştırmada en uzun kenar (px) ve JPEG kalitesi. */
export const IMAGE_EDGE = 900;
export const IMAGE_QUALITY = 0.62;
/** Tüm notlardaki resimlerin toplam üst sınırı (karakter ≈ bayt). Tarayıcı deposu ~5 MB; görevlere yer kalsın. */
export const IMAGE_BUDGET = 2_200_000;

/** Kenarları oranı koruyarak sığdırır (büyütmez). */
export function fitSize(w: number, h: number, edge = IMAGE_EDGE): { w: number; h: number } {
  if (w <= 0 || h <= 0) return { w: 0, h: 0 };
  const k = Math.min(1, edge / Math.max(w, h));
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

const isImage = (x: unknown): x is string => typeof x === 'string' && x.startsWith('data:image/');

/** file_path sütunu → resim listesi. Eski/boş/bozuk değer boş liste döner. */
export function parseImages(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.startsWith('[')) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter(isImage).slice(0, MAX_NOTE_IMAGES) : [];
  } catch {
    return [];
  }
}

/** Resim listesi → file_path sütunu (yoksa null). */
export function packImages(images: string[] | undefined): string | null {
  const list = (images ?? []).filter(isImage).slice(0, MAX_NOTE_IMAGES);
  return list.length ? JSON.stringify(list) : null;
}

/** Notlardaki resimlerin toplam boyutu (silinmiş notlar hariç). */
export function imagesSize(notes: { images?: string[]; deletedAt?: string }[]): number {
  let n = 0;
  for (const x of notes) if (!x.deletedAt) for (const i of x.images ?? []) n += i.length;
  return n;
}

/** Yeni resim eklenebilir mi: not başına sınır ve toplam bütçe. */
export function canAddImage(current: string[], others: number, next: string, budget = IMAGE_BUDGET): 'ok' | 'full' | 'space' {
  if (current.length >= MAX_NOTE_IMAGES) return 'full';
  const mine = current.reduce((a, b) => a + b.length, 0);
  return others + mine + next.length > budget ? 'space' : 'ok';
}
