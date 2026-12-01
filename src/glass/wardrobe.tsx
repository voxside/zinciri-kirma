// Market çizimleri: Kor'un postları ve aksesuarları, yoldaşlar, halka ışığı. Durağan vektör; hareket yalnızca transform/opacity.

import { memo, type ReactNode, useId, useState } from 'react';
import { Image, type StyleProp, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Stop } from 'react-native-svg';

import { useLoadout, useMainCat } from '@/hooks/use-market';
import { PixelSprite } from '@/pixel/pixel-sprite';
import { type CatCoat, catGrid } from '@/pixel/sprites';
import type { CatMood } from '@/shared/game';
import type { CharacterArt, MarketItem } from '@/shared/market';
import { useTheme } from '@/theme/theme-context';
import { AccessoryShape, SmoothCat } from './creatures';

const INK = '#3A1A0C';

/** Köz'ün piksel postu */
const KOZ_COAT: CatCoat = { hi: '#FFF0DC', o: '#FFCFA6', d: '#E9A06F', l: '#FFF6EA', p: '#FF9DBB' };

export const COATS: Record<string, CatCoat> = {
  gece: { hi: '#A9B8EE', o: '#6173BC', d: '#333F78', l: '#E3E9FF', p: '#FF9AC2' },
  kar: { hi: '#FFFFFF', o: '#E9EEF6', d: '#9FB2C9', l: '#FFFFFF', p: '#FFB3C4' },
  altin: { hi: '#FFF3B8', o: '#FFCB3D', d: '#B97A00', l: '#FFF7D6', p: '#FF9A7A' },
};

/** Piksel ızgaraları post başına bir kez üretilir. */
const pixelCache = new Map<string, ReturnType<typeof catGrid>>();
function coatGrid(id: string | undefined, mood: CatMood, girl: boolean) {
  const key = `${id ?? ''}:${mood}:${girl}`;
  let g = pixelCache.get(key);
  if (!g) pixelCache.set(key, (g = catGrid(mood, id ? COATS[id] : girl ? KOZ_COAT : undefined, girl)));
  return g;
}

/** Ana karakter: takılı PNG, post ve aksesuarla. `size`: genişlik (kedi ızgarası oranında). */
export function KorArt({ mood, size }: { mood: CatMood; size: number }) {
  const t = useTheme();
  const { character, accessory } = useLoadout();
  const girl = useMainCat() === 'koz';
  if (character?.art) return <Picture art={character.art} mood={mood} size={size} fallback={<SmoothCat mood={mood} size={size} girl={girl} />} />;
  if (t.look !== 'glass') return <PixelSprite grid={coatGrid(character?.id, mood, girl)} size={size / 24} />;
  return <SmoothCat mood={mood} size={size} coat={character ? COATS[character.id] : undefined} accessory={accessory?.id} girl={girl} />;
}

/** Yalnızca seçili ana kedi */
export function BaseKor({ mood, size }: { mood: CatMood; size: number }) {
  const t = useTheme();
  const girl = useMainCat() === 'koz';
  if (t.look === 'pixel') return <PixelSprite grid={coatGrid(undefined, mood, girl)} size={size / 24} />;
  return <SmoothCat mood={mood} size={size} girl={girl} />;
}

/** Takılı olsun olmasın, verilen karakterin çizimi (düşen figür). */
export function WornKor({ item, mood, size }: { item: MarketItem; mood: CatMood; size: number }) {
  const t = useTheme();
  if (item.art) return <Picture art={item.art} mood={mood} size={size} fallback={<SmoothCat mood={mood} size={size} />} />;
  if (t.look === 'pixel') return <PixelSprite grid={coatGrid(item.id, mood, false)} size={size / 24} />;
  return <SmoothCat mood={mood} size={size} coat={COATS[item.id]} />;
}

/** Yalnızca aksesuar */
export function AccessoryArt({ id, size }: { id: string; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="-6 -2 112 112">
      <AccessoryShape id={id} />
    </Svg>
  );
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
  return <Buddy id={item.id} size={size} />;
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
  return (
    <View style={[{ width: size, height: size }, style]} pointerEvents="none">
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
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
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
      <Picture art={item.art} mood="happy" size={size} fallback={<SmoothCat mood="happy" size={size} />} />
    ) : (
      <SmoothCat mood="happy" size={size} coat={COATS[item.id]} />
    );
  }
  if (item.slot === 'accessory') return <SmoothCat mood="calm" size={size} accessory={item.id} />;
  if (item.slot === 'companion') return <CompanionArt item={item} size={size} />;
  if (item.slot === 'frame') return <RingFrame id={item.id} size={size} />;
  if (item.slot === 'glow') return <Halo size={size} />;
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
