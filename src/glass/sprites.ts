// 2.5D sprite'lar: assets/raw/ içindeki yeşil perdeli sayfalardan scripts/process-sprites.mjs ile kesilir.
// Kimlikler (kor, koz, tilki…) değişmez; burada yalnızca hangi kimliğin hangi çizimle görüneceği eşlenir.

import type { ImageSourcePropType } from 'react-native';

import type { Species } from '@/shared/pets';

export const SPRITE = {
  kor: require('@/assets/sprites/kor.png'),
  koz: require('@/assets/sprites/koz.png'),
  'pink-fish': require('@/assets/sprites/pink-fish.png'),
  'blue-fish': require('@/assets/sprites/blue-fish.png'),
  'green-fish': require('@/assets/sprites/green-fish.png'),
  piksel: require('@/assets/sprites/piksel.png'),
  boncuk: require('@/assets/sprites/boncuk.png'),
  nota: require('@/assets/sprites/nota.png'),
  bilge: require('@/assets/sprites/bilge.png'),
  zipir: require('@/assets/sprites/zipir.png'),
  'hat-bucket': require('@/assets/sprites/hat-bucket.png'),
  'scarf-orange': require('@/assets/sprites/scarf-orange.png'),
  'glasses-round': require('@/assets/sprites/glasses-round.png'),
  'chain-link-base': require('@/assets/sprites/chain-link-base.png'),
  'chain-link-gold': require('@/assets/sprites/chain-link-gold.png'),
  kivil: require('@/assets/sprites/kivil.png'),
  pofuduk: require('@/assets/sprites/pofuduk.png'),
  'fx-confetti': require('@/assets/sprites/fx-confetti.png'),
  'fx-sun-glow': require('@/assets/sprites/fx-sun-glow.png'),
  'fx-aurora-ring': require('@/assets/sprites/fx-aurora-ring.png'),
} satisfies Record<string, ImageSourcePropType>;

export type SpriteId = keyof typeof SPRITE;

/** Doğal boy (piksel, kırpma boşluğu dahil). Betik yeniden çalışınca güncellenir: tests/sprites.test.mjs denetler. */
export const SPRITE_SIZE: Record<SpriteId, readonly [number, number]> = {
  kor: [191, 259],
  koz: [181, 259],
  'pink-fish': [243, 222],
  'blue-fish': [242, 205],
  'green-fish': [243, 222],
  piksel: [224, 243],
  boncuk: [224, 224],
  nota: [158, 280],
  bilge: [226, 270],
  zipir: [290, 320],
  'hat-bucket': [244, 200],
  'scarf-orange': [218, 223],
  'glasses-round': [272, 151],
  'chain-link-base': [128, 255],
  'chain-link-gold': [227, 306],
  kivil: [132, 152],
  pofuduk: [160, 122],
  'fx-confetti': [246, 210],
  'fx-sun-glow': [249, 320],
  'fx-aurora-ring': [270, 161],
};

/** Deniz canlısı türü (eski hayvan kimliği) → çizim. Kaplumbağa: pembe balığın yeşile döndürülmüş hali. */
export const SPECIES_SPRITE: Record<Species, SpriteId> = {
  tilki: 'piksel',
  kus: 'nota',
  kunduz: 'boncuk',
  tavsan: 'zipir',
  baykus: 'bilge',
  kurbaga: 'pink-fish',
  penguen: 'blue-fish',
  kaplumbaga: 'green-fish',
};

/** Sola bakan çizimler: yüzüş yönü sağa göre hesaplandığı için yatayda çevrilir. */
export const FACES_LEFT: ReadonlySet<SpriteId> = new Set(['pink-fish', 'blue-fish', 'green-fish', 'boncuk']);

/** Market aksesuarı (kimlik değişmez) → çizim. "tac" artık şapka çizimiyle görünür. */
export const ACCESSORY_SPRITE: Record<string, SpriteId> = { atki: 'scarf-orange', gozluk: 'glasses-round', tac: 'hat-bucket' };

/**
 * Aksesuarın ana karakter üstündeki yeri: karakter çiziminin genişlik/yüksekliğine oranla merkez (x, y) ve genişlik (w).
 * Gözlük camları gözlere, atkı boyna, şapka başa oturur. `crop`: çizimin üstten kırpılan oranı; o zaman `y` görünen
 * parçanın üst kenarıdır. Atkı çiziminin üstündeki halka boşluğu kırpılır: atkı göğüse konmuş bir kap gibi değil,
 * çenenin altından boyna sarılmış gibi görünür.
 */
export const WEAR: Record<'kor' | 'koz', Record<string, { x: number; y: number; w: number; crop?: number }>> = {
  kor: { atki: { x: 0.5, y: 0.6, w: 0.7, crop: 0.26 }, gozluk: { x: 0.67, y: 0.44, w: 0.92 }, tac: { x: 0.57, y: 0.14, w: 0.8 } },
  koz: { atki: { x: 0.49, y: 0.6, w: 0.7, crop: 0.26 }, gozluk: { x: 0.63, y: 0.437, w: 0.99 }, tac: { x: 0.53, y: 0.14, w: 0.82 } },
};
/** Çizim sırası: atkı gövdenin, gözlük yüzün, şapka hepsinin üstünde */
export const WEAR_ORDER = ['atki', 'gozluk', 'tac'] as const;

/**
 * Market postları ana karakterin renk takımını değiştirir (fiyat ve çarpanları aynı). Sprite tek renk olduğu için renk
 * süzgeciyle: gece mavi-lacivert, kar beyaz-buz, altın sarı.
 */
export const COAT_FILTER: Record<string, string> = {
  gece: 'hue-rotate(42deg) saturate(1.2) brightness(0.9)',
  kar: 'saturate(0.22) brightness(1.2) contrast(0.92)',
  altin: 'sepia(0.85) saturate(2.4) hue-rotate(-8deg) brightness(1.06)',
};

/** Yoldaş (market kimliği) → çizim; çizimi olmayan yoldaş eski vektörle kalır. */
export const COMPANION_SPRITE: Record<string, SpriteId> = { kivil: 'kivil', pofuduk: 'pofuduk' };
