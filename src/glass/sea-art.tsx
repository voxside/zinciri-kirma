// Su dünyasının çizimleri: ana karakter (su perisi) ve ilgi alanı deniz canlıları. 2.5D vinil-kil sprite'lar
// (src/glass/sprites.ts). Her çizimin tek yüz ifadesi var; ruh hali duruştan, hızdan ve ışıktan anlaşılır: uykuda ve
// bitkinken biraz solar, üzgünken rengi söner. Yüzüş src/components/aquarium.tsx'te; buradaki canlanma yalnızca suyun
// içindeki hafif süzülmedir (transform), her canlı kendi fazında.

import { memo, type ReactNode } from 'react';
import { Image, type ImageStyle, type StyleProp, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { FaceOverride } from '@/shared/aquarium';
import type { CatMood } from '@/shared/game';
import type { PetKind, PetMood } from '@/shared/pets';
import { ACCESSORY_SPRITE, COAT_FILTER, FACES_LEFT, SPECIES_SPRITE, SPRITE, SPRITE_SIZE, type SpriteId, WEAR, WEAR_ORDER } from './sprites';

/** Kutunun içine sığan çizim boyu (oran korunur) */
export function fit(id: SpriteId, box: number, scale = 1): { w: number; h: number } {
  const [w, h] = SPRITE_SIZE[id];
  const k = (box * scale) / Math.max(w, h);
  return { w: w * k, h: h * k };
}

/** Tek sprite resmi. `flip`: yatayda çevir. `filter`: renk süzgeci (post, uyku). */
export function Sprite({ id, w, h, flip = false, filter, style }: { id: SpriteId; w: number; h: number; flip?: boolean; filter?: string; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={SPRITE[id]}
      resizeMode="contain"
      accessibilityIgnoresInvertColors
      style={[{ width: w, height: h }, flip && { transform: [{ scaleX: -1 }] }, filter ? { filter } : null, style]}
    />
  );
}

/** Kimlikten türeyen, her açılışta aynı faz (canlılar birbirinden farklı süzülsün) */
const phaseOf = (key: string) => {
  let h = 7;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) % 997;
  return h / 997;
};

/** Suyun içinde süzülme: hafif yukarı-aşağı ve sallanma. Uykuda daha yavaş ve küçük. */
function Bob({ size, still, phase, slow, children }: { size: number; still: boolean; phase: number; slow: boolean; children: ReactNode }) {
  const lift = size * (slow ? 0.018 : 0.035);
  const tilt = slow ? 1.5 : 3;
  const anim = {
    '0%': { transform: [{ translateY: 0 }, { rotate: `${-tilt}deg` }] },
    '50%': { transform: [{ translateY: -lift }, { rotate: `${tilt}deg` }] },
    '100%': { transform: [{ translateY: 0 }, { rotate: `${-tilt}deg` }] },
  };
  const seconds = (slow ? 5.2 : 3.1) + phase * 1.4;
  return (
    <Animated.View
      style={[
        { width: size, height: size, alignItems: 'center', justifyContent: 'center' },
        !still && {
          animationName: anim,
          animationDuration: `${seconds.toFixed(2)}s`,
          animationDelay: `${(-phase * seconds).toFixed(2)}s`,
          animationIterationCount: 'infinite',
          animationTimingFunction: 'ease-in-out',
        },
      ]}>
      {children}
    </Animated.View>
  );
}

/**
 * Ruh haline göre ışık: uykuda ve bitkinken soluk, üzgünken biraz sönük. CSS filter yerine saydamlık kullanılır:
 * iOS Safari, yuvarlak kırpılmış fanusun içindeki süzgeçli ve hareketli katmanları hiç çizmeyebiliyordu (uykuda
 * bütün canlılara süzgeç eklendiği için gece balıklar kayboluyordu).
 */
function moodDim(face: FaceOverride, sad: boolean): number {
  if (face === 'tired') return 0.82;
  if (face === 'sleep') return 0.88;
  return sad ? 0.92 : 1;
}

export interface SpriteProps {
  mood: CatMood;
  /** Uyku ya da bitkinlik ruh halinin önüne geçer */
  face?: FaceOverride;
  size: number;
  girl?: boolean;
  /** Market postu (gece, kar, altin): renk takımı */
  coat?: string;
  /** Market aksesuarı (atki, gozluk, tac) */
  accessory?: string;
  /** Süzülme kapalı (market kartı, hareket azaltma) */
  still?: boolean;
}

/** Ana karakter: su perisi (Kor ya da Köz), postu ve aksesuarıyla. */
export const WaterSprite = memo(function WaterSprite({ mood, face = null, size, girl = false, coat, accessory, still = true }: SpriteProps) {
  const id: 'kor' | 'koz' = girl ? 'koz' : 'kor';
  const { w, h } = fit(id, size, 0.94);
  const x0 = (size - w) / 2;
  const y0 = (size - h) / 2;
  const filter = coat ? COAT_FILTER[coat] : undefined;
  const dim = moodDim(face, mood === 'sad');
  const worn = accessory && ACCESSORY_SPRITE[accessory] ? WEAR_ORDER.filter((a) => a === accessory) : [];
  return (
    <Bob size={size} still={still} phase={phaseOf(id)} slow={face === 'sleep'}>
      <View style={{ width: size, height: size }}>
        <Sprite id={id} w={w} h={h} filter={filter} style={{ position: 'absolute', left: x0, top: y0, opacity: dim }} />
        {worn.map((a) => {
          const at = WEAR[id][a];
          const sid = ACCESSORY_SPRITE[a];
          const aw = at.w * w;
          const ah = (aw * SPRITE_SIZE[sid][1]) / SPRITE_SIZE[sid][0];
          const ax = x0 + at.x * w - aw / 2;
          if (at.crop)
            return (
              <View key={a} style={{ position: 'absolute', left: ax, top: y0 + at.y * h, width: aw, height: ah * (1 - at.crop), overflow: 'hidden' }}>
                <Sprite id={sid} w={aw} h={ah} style={{ position: 'absolute', left: 0, top: -ah * at.crop }} />
              </View>
            );
          return <Sprite key={a} id={sid} w={aw} h={ah} style={{ position: 'absolute', left: ax, top: y0 + at.y * h - ah / 2 }} />;
        })}
      </View>
    </Bob>
  );
});

/**
 * İlgi alanı deniz canlısı. Sağa bakar; yüzüş yönüne göre çevirme dışarıda yapılır. Aynı türden ikincisi (variant)
 * renk tonuyla ayrışır.
 */
export const SeaCreature = memo(function SeaCreature({ kind, mood, face = null, size, still = true }: { kind: PetKind; mood: PetMood; face?: FaceOverride; size: number; still?: boolean }) {
  const id = SPECIES_SPRITE[kind.species] ?? 'piksel';
  const { w, h } = fit(id, size, 0.9);
  const sleeping = face === 'sleep' || mood === 'asleep';
  const tone = kind.variant ? `hue-rotate(${(kind.variant * 75) % 360}deg)` : '';
  const filter = tone || undefined;
  const dim = moodDim(sleeping ? 'sleep' : face, mood === 'worried');
  return (
    <Bob size={size} still={still} phase={phaseOf(kind.species + kind.variant)} slow={sleeping}>
      <Sprite id={id} w={w} h={h} flip={FACES_LEFT.has(id)} filter={filter} style={dim < 1 ? { opacity: dim } : undefined} />
    </Bob>
  );
});
