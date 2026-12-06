// Market çizimleri: ana karakterin (su perisi) postları ve aksesuarları, yoldaşlar, halka ışığı, parıltı ve kutlama.
// Çizimi olanlar 2.5D sprite (./sprites.ts); olmayanlar (Aycık, Kozmik ışık, Yıldız yağmuru, Prestij) vektör kalır.
// Hareket yalnızca transform/opacity. Ana karakterin kendisi: ./sea-art.tsx

import { memo, type ReactNode, useId, useState } from 'react';
import { Image, type StyleProp, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Stop } from 'react-native-svg';

import { useLoadout, useMainCat } from '@/hooks/use-market';
import type { FaceOverride } from '@/shared/aquarium';
import type { CatMood } from '@/shared/game';
import type { CharacterArt, MarketItem } from '@/shared/market';
import { fit, Sprite, WaterSprite } from './sea-art';
import { ACCESSORY_SPRITE, COMPANION_SPRITE, type SpriteId } from './sprites';

/** Kutunun ortasında tek sprite */
function Centered({ id, size, scale = 0.9 }: { id: SpriteId; size: number; scale?: number }) {
  const { w, h } = fit(id, size, scale);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Sprite id={id} w={w} h={h} />
    </View>
  );
}

const INK = '#3A1A0C';

/** Ana karakter: takılı PNG, post ve aksesuarla. `face`: uyku ya da bitkinlik; `still`: yüzgeçler durur. */
export function KorArt({ mood, size, face = null, still = true }: { mood: CatMood; size: number; face?: FaceOverride; still?: boolean }) {
  const { character, accessory } = useLoadout();
  const girl = useMainCat() === 'koz';
  const sprite = <WaterSprite mood={mood} face={face} size={size} girl={girl} coat={character?.id} accessory={accessory?.id} still={still} />;
  if (character?.art) return <Picture art={character.art} mood={mood} size={size} fallback={sprite} />;
  return sprite;
}

/** Yalnızca seçili ana karakter (post ve aksesuar olmadan) */
export function BaseKor({ mood, size }: { mood: CatMood; size: number }) {
  const girl = useMainCat() === 'koz';
  return <WaterSprite mood={mood} size={size} girl={girl} />;
}

/** Takılı olsun olmasın, verilen postun çizimi (düşen figür). */
export function WornKor({ item, mood, size }: { item: MarketItem; mood: CatMood; size: number }) {
  const sprite = <WaterSprite mood={mood} size={size} coat={item.id} />;
  if (item.art) return <Picture art={item.art} mood={mood} size={size} fallback={sprite} />;
  return sprite;
}

/** Yalnızca aksesuar */
export function AccessoryArt({ id, size }: { id: string; size: number }) {
  const sid = ACCESSORY_SPRITE[id];
  return sid ? <Centered id={sid} size={size} /> : <View style={{ width: size, height: size }} />;
}

/** Dosya yüklenemezse yedek çizim görünür; boş alan kalmaz. */
function Picture({ art, mood, size, fallback }: { art: CharacterArt; mood: CatMood; size: number; fallback: ReactNode }) {
  const uri = art[mood] ?? art.calm ?? art.base;
  const [failed, setFailed] = useState('');
  if (failed === uri) return <>{fallback}</>;
  return <Image source={{ uri }} onError={() => setFailed(uri)} style={{ width: size, height: size }} resizeMode="contain" accessibilityIgnoresInvertColors />;
}

// ── Yoldaşlar ───────────────────────────────────────────────────────────────
export const CompanionArt = memo(function CompanionArt({ item, size, mood = 'happy' }: { item: MarketItem; size: number; mood?: CatMood }) {
  if (item.art) return <Picture art={item.art} mood={mood} size={size} fallback={<View style={{ width: size, height: size }} />} />;
  const sid = COMPANION_SPRITE[item.id];
  return sid ? <Centered id={sid} size={size} scale={0.86} /> : <Buddy id={item.id} size={size} />;
});

function Buddy({ id, size }: { id: string; size: number }) {
  const uid = useId().replace(/:/g, '');
  const face = (y: number, gap = 13) => (
    <G>
      {[50 - gap, 50 + gap].map((x) => (
        <G key={x}>
          <Ellipse cx={x} cy={y} rx={5} ry={6.4} fill={INK} />
          <Circle cx={x - 1.6} cy={y - 2.4} r={1.9} fill="#fff" />
        </G>
      ))}
      <Path d={`M43 ${y + 10} Q50 ${y + 17} 57 ${y + 10}`} stroke={INK} strokeWidth={3} strokeLinecap="round" fill="none" />
      <Ellipse cx={50 - gap - 8} cy={y + 9} rx={5} ry={3} fill="#FF6F86" fillOpacity={0.5} />
      <Ellipse cx={50 + gap + 8} cy={y + 9} rx={5} ry={3} fill="#FF6F86" fillOpacity={0.5} />
    </G>
  );
  const grad = (a: string, b: string, c: string) => (
    <Defs>
      <RadialGradient id={uid} cx="42%" cy="32%" r="75%">
        <Stop offset="0" stopColor={a} />
        <Stop offset="0.55" stopColor={b} />
        <Stop offset="1" stopColor={c} />
      </RadialGradient>
    </Defs>
  );
  const fill = `url(#${uid})`;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {id === 'kivil' ? (
        <>
          {grad('#FFF1B0', '#FFA63D', '#E8501C')}
          <Path d="M52 4 C58 22 84 34 84 62 C84 84 68 96 50 96 C32 96 16 84 16 62 C16 46 26 40 28 26 C36 30 39 36 40 42 C46 32 50 20 52 4 Z" fill={fill} />
          <Path d="M50 52 C58 60 68 66 68 77 C68 88 60 93 50 93 C40 93 32 88 32 77 C32 66 44 62 50 52 Z" fill="#FFE39A" fillOpacity={0.75} />
          {face(66)}
        </>
      ) : id === 'pofuduk' ? (
        <>
          {grad('#FFFFFF', '#EAF4FF', '#B7CDEA')}
          <Path d="M24 84 C8 84 4 64 18 57 C14 38 34 28 44 37 C52 20 80 26 78 48 C94 50 96 80 78 84 Z" fill={fill} />
          {face(62)}
        </>
      ) : id === 'aycik' ? (
        <>
          {grad('#FFFCE0', '#FFE38A', '#E3A93A')}
          <Path d="M60 6 A44 44 0 1 0 92 70 A36 36 0 0 1 60 6 Z" fill={fill} />
          <G transform="translate(-10 4)">{face(58, 11)}</G>
          <Path d="M80 22 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 l8 -3 Z" fill="#FFF6C9" />
        </>
      ) : null}
    </Svg>
  );
}

// ── Halka ışığı ─────────────────────────────────────────────────────────────
const FRAMES: Record<string, [string, string]> = { aurora: ['#2DD4BF', '#7C6CFF'], kozmik: ['#FF6FB5', '#5B7CFF'] };

/** Halkanın arkasında duran yumuşak ışık; metale dokunmaz. */
export const RingFrame = memo(function RingFrame({ id, size, style }: { id: string; size: number; style?: StyleProp<ViewStyle> }) {
  const uid = useId().replace(/:/g, '');
  const c = FRAMES[id];
  if (!c) return null;
  // Kuzey ışığı: kabarcıklı hale fanusun dibinde süzülür, arkada yumuşak ışık
  const ring = id === 'aurora' ? fit('fx-aurora-ring', size, 0.98) : null;
  return (
    <View style={[{ width: size, height: size }, style]} pointerEvents="none">
      {ring ? (
        <Sprite id="fx-aurora-ring" w={ring.w} h={ring.h} style={{ position: 'absolute', left: (size - ring.w) / 2, top: size * 0.86 - ring.h / 2, opacity: 0.9 }} />
      ) : null}
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          {c.map((x, i) => (
            <RadialGradient key={x} id={`${uid}${i}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0.6" stopColor={x} stopOpacity={0} />
              <Stop offset="0.78" stopColor={x} stopOpacity={0.85} />
              <Stop offset="1" stopColor={x} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        <Circle cx={50} cy={47} r={47} fill={`url(#${uid}0)`} />
        <Circle cx={50} cy={53} r={47} fill={`url(#${uid}1)`} fillOpacity={0.8} />
      </Svg>
    </View>
  );
});

const TWINKLES = [[18, 26, 5], [80, 20, 4], [88, 62, 5], [14, 68, 4]] as const;

/** Günlük parıltı: karakterin arkasında altın hale. */
export function Halo({ size }: { size: number }) {
  const uid = useId().replace(/:/g, '');
  // Yeşil sızma riski olmasın diye sahnede sprite değil temiz ışınsal geçiş; ekran karışımıyla suya ışık gibi oturur.
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" style={{ mixBlendMode: 'screen' }}>
      <Defs>
        <RadialGradient id={uid} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFF3B8" stopOpacity={0.95} />
          <Stop offset="0.5" stopColor="#FFD36B" stopOpacity={0.42} />
          <Stop offset="1" stopColor="#FFD36B" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={50} cy={50} r={50} fill={`url(#${uid})`} />
      {TWINKLES.map(([x, y, r]) => (
        <Path key={x} d={`M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z`} fill="#FFFBE0" />
      ))}
    </Svg>
  );
}

// ── Kutlama renkleri ────────────────────────────────────────────────────────
export const CONFETTI: Record<string, string[]> = {
  seker: ['#FF8FB1', '#FFC3A0', '#A0E7E5', '#B4A7FF', '#FFF1A8'],
  yildiz: ['#FFF6C9', '#FFD36B', '#9BB8FF', '#FFFFFF', '#6C8CFF'],
};

/** Market kartındaki küçük resim. */
export function ItemArt({ item, size }: { item: MarketItem; size: number }) {
  if (item.slot === 'character') {
    return item.art ? (
      <Picture art={item.art} mood="happy" size={size} fallback={<WaterSprite mood="happy" size={size} />} />
    ) : (
      <WaterSprite mood="happy" size={size} coat={item.id} />
    );
  }
  if (item.slot === 'accessory') return <WaterSprite mood="calm" size={size} accessory={item.id} />;
  if (item.slot === 'companion') return <CompanionArt item={item} size={size} />;
  if (item.slot === 'frame') return item.id === 'aurora' ? <Centered id="fx-aurora-ring" size={size} scale={0.96} /> : <RingFrame id={item.id} size={size} />;
  if (item.slot === 'glow') return <Centered id="fx-sun-glow" size={size} scale={0.98} />;
  if (item.slot === 'confetti' && item.id === 'seker') return <Centered id="fx-confetti" size={size} />;
  if (item.slot === 'confetti') {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {(CONFETTI[item.id] ?? []).flatMap((c, i) =>
          [0, 1, 2].map((k) => {
            const a = ((i * 3 + k) / 15) * Math.PI * 2;
            const r = 16 + k * 14;
            return (
              <Path
                key={`${i}${k}`}
                d="M-6 -4 h12 v8 h-12 Z"
                fill={c}
                transform={`translate(${(50 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)}) rotate(${i * 47 + k * 30})`}
              />
            );
          }),
        )}
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="-10 -10 120 120">
      <Path d="M50 4 L63 36 L97 38 L71 60 L80 94 L50 75 L20 94 L29 60 L3 38 L37 36 Z" fill="#FFC23D" stroke="#D98A00" strokeWidth={4} strokeLinejoin="round" />
      <Path d="M50 18 L58 40 L36 42 Z" fill="#FFF3C4" fillOpacity={0.8} />
    </Svg>
  );
}
