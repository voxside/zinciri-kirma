// Cam görünümün pürüzsüz (vektör) kedisi ve petleri: piksel hallerinin aynı karakterleri, aynı ruh halleri.

import { memo, useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Stop } from 'react-native-svg';

import { usePetGrid } from '@/pixel/use-pet-grid';
import { PixelSprite } from '@/pixel/pixel-sprite';
import { type CatCoat, coinGrid } from '@/pixel/sprites';
import type { CatMood } from '@/shared/game';
import { tintHex } from '@/shared/palette';
import type { PetKind, PetMood } from '@/shared/pets';
import { useTheme } from '@/theme/theme-context';

const INK = '#3A1A0C';
const line = (w: number) => ({ stroke: INK, strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }) as const;

/** Kedinin çizim kutusunda (viewBox -6 -2 112 112) aksesuar */
export function AccessoryShape({ id }: { id?: string }) {
  return id === 'atki' ? (
    <>
      <Path d="M24 79 Q50 97 76 79 L79 87 Q50 106 21 87 Z" fill="#FF7A1A" />
      <Path d="M62 91 L74 87 L80 104 L68 107 Z" fill="#E65F00" />
      <Path d="M27 84 Q50 99 73 84" stroke="#FFB27A" strokeWidth={2} fill="none" />
    </>
  ) : id === 'gozluk' ? (
    <G stroke="#14323A" strokeWidth={3.4} fill="#BDF3EE" fillOpacity={0.28}>
      <Circle cx={32} cy={53} r={13.5} />
      <Circle cx={68} cy={53} r={13.5} />
      <Path d="M45.5 52 Q50 48 54.5 52 M18.5 51 L11 48 M81.5 51 L89 48" fill="none" />
    </G>
  ) : id === 'tac' ? (
    <>
      <Path d="M31 25 L27 4 L40 14 L50 -1 L60 14 L73 4 L69 25 Q50 18 31 25 Z" fill="#FFC93D" stroke="#B97A00" strokeWidth={2.4} strokeLinejoin="round" />
      <Circle cx={50} cy={14} r={3.6} fill="#2DD4BF" />
      <Circle cx={37} cy={17} r={2.6} fill="#FF6F86" />
      <Circle cx={63} cy={17} r={2.6} fill="#FF6F86" />
    </>
  ) : null;
}

/** Köz'ün kendi postu */
const KOZ = { a: '#FFF0DC', b: '#FFCFA6', c: '#E9A06F', body: '#F3B185', paw: '#FFD6B3', ear: '#F8BE92', flap: '#F0AC7C', inner: '#FF9DBB', belly: '#FFF6EA', muzzle: '#FFF9F1', stripe: '#D98C5C' };
/** Kor'un kendi postu */
const KOR = { a: '#FFD39A', b: '#FFA64D', c: '#E07A1F', body: '#E8862B', paw: '#FFB05C', ear: '#F39A3E', flap: '#E98A2E', inner: '#FF9AA8', belly: '#FFE9C9', muzzle: '#FFEFD6', stripe: '#C9641A' };

export const SmoothCat = memo(function SmoothCat({ mood, size, coat, accessory, girl }: { mood: CatMood; size: number; coat?: CatCoat; accessory?: string; girl?: boolean }) {
  const fur = coat
    ? { a: coat.hi, b: coat.o, c: coat.d, body: coat.o, paw: coat.o, ear: coat.o, flap: coat.o, inner: coat.p, belly: coat.l, muzzle: coat.l, stripe: coat.d }
    : girl
      ? KOZ
      : KOR;
  const id = useId().replace(/:/g, '');
  const sad = mood === 'sad';
  return (
    <Svg width={size} height={size} viewBox="-6 -2 112 112">
      <Defs>
        <RadialGradient id={`${id}f`} cx="42%" cy="30%" r="78%">
          <Stop offset="0" stopColor={fur.a} />
          <Stop offset="0.55" stopColor={fur.b} />
          <Stop offset="1" stopColor={fur.c} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={50} cy={90} rx={27} ry={13} fill={fur.body} />
      <Ellipse cx={50} cy={91} rx={17} ry={9} fill={fur.belly} />
      {mood === 'joy' ? (
        <>
          <Ellipse cx={17} cy={76} rx={8} ry={10} fill={fur.paw} transform="rotate(-28 17 76)" />
          <Ellipse cx={83} cy={76} rx={8} ry={10} fill={fur.paw} transform="rotate(28 83 76)" />
        </>
      ) : (
        <>
          <Ellipse cx={36} cy={98} rx={9} ry={6.5} fill={fur.paw} />
          <Ellipse cx={64} cy={98} rx={9} ry={6.5} fill={fur.paw} />
        </>
      )}
      {sad ? (
        <>
          <Path d="M20 42 C4 38 -5 54 0 68 C10 72 20 62 25 50 Z" fill={fur.flap} />
          <Path d="M80 42 C96 38 105 54 100 68 C90 72 80 62 75 50 Z" fill={fur.flap} />
          <Path d="M17 47 C7 46 2 56 5 63 C12 63 18 57 21 51 Z" fill={fur.inner} />
          <Path d="M83 47 C93 46 98 56 95 63 C88 63 82 57 79 51 Z" fill={fur.inner} />
        </>
      ) : (
        <>
          <Path d="M15 46 L17 9 Q18 3 24 7 L48 26 Z" fill={fur.ear} />
          <Path d="M85 46 L83 9 Q82 3 76 7 L52 26 Z" fill={fur.ear} />
          <Path d="M22 34 L23 16 L36 26 Z" fill={fur.inner} />
          <Path d="M78 34 L77 16 L64 26 Z" fill={fur.inner} />
        </>
      )}
      <Path d="M11 54 C11 30 28 20 50 20 C72 20 89 30 89 54 C89 76 72 85 50 85 C28 85 11 76 11 54 Z" fill={`url(#${id}f)`} />
      <Path d="M50 22 L50 34 M41 24 L43 33 M59 24 L57 33" {...line(4)} stroke={fur.stripe} />
      <Ellipse cx={50} cy={68} rx={19} ry={13} fill={fur.muzzle} />
      <Path d="M8 62 L-3 59 M8 67 L-3 69 M92 62 L103 59 M92 67 L103 69" {...line(1.6)} stroke="#7A3D14" strokeOpacity={0.6} />
      {mood === 'joy' ? (
        <>
          <Path d="M24 55 Q32 43 40 55 M60 55 Q68 43 76 55" {...line(4.6)} />
          <Ellipse cx={22} cy={66} rx={7.5} ry={4.6} fill="#FF6F86" fillOpacity={0.6} />
          <Ellipse cx={78} cy={66} rx={7.5} ry={4.6} fill="#FF6F86" fillOpacity={0.6} />
        </>
      ) : sad ? (
        <>
          <Path d="M23 49 Q31 43 40 44 M77 49 Q69 43 60 44" {...line(3.2)} stroke="#B4591A" />
          <Path d="M24 56 A8.5 8 0 0 0 41 56 Z" fill={INK} />
          <Path d="M59 56 A8.5 8 0 0 0 76 56 Z" fill={INK} />
          <Circle cx={30} cy={59} r={1.8} fill="#fff" />
          <Circle cx={65} cy={59} r={1.8} fill="#fff" />
          <Path d="M25 66 C21 72 21 77 25 77 C29 77 29 72 25 66 Z" fill="#7FD8F5" />
        </>
      ) : (
        [32, 68].map((x) => (
          <G key={x}>
            <Ellipse cx={x} cy={mood === 'happy' ? 51 : 54} rx={mood === 'happy' ? 8.4 : 7} ry={mood === 'happy' ? 10 : 8.6} fill={INK} />
            <Circle cx={x - 2.4} cy={mood === 'happy' ? 46.5 : 51} r={mood === 'happy' ? 3.4 : 2.4} fill="#fff" />
            {mood === 'happy' ? <Circle cx={x + 2.8} cy={55} r={1.8} fill="#9BE7FF" /> : null}
          </G>
        ))
      )}
      <Path d="M46 61 Q50 59 54 61 Q52 66 50 66 Q48 66 46 61 Z" fill="#E8697F" />
      {sad ? <Path d="M42 77 Q50 69 58 77" {...line(3)} /> : null}
      {mood === 'calm' ? <Path d="M45 72 L55 72" {...line(3)} /> : null}
      {mood === 'happy' ? <Path d="M39 70 Q44.500 77 50 71 Q55.500 77 61 70" {...line(3)} /> : null}
      {mood === 'joy' ? (
        <>
          <Path d="M37 68 Q50 72 63 68 Q62 84 50 84 Q38 84 37 68 Z" fill="#8E1F2B" />
          <Ellipse cx={50} cy={80} rx={7.5} ry={4} fill="#FF8A9A" />
        </>
      ) : null}
      {girl ? (
        <>
          {mood === 'joy' ? null : (
            <Path d="M24 47 L19 43 M23 52 L17 50 M76 47 L81 43 M77 52 L83 50" {...line(2.6)} />
          )}
          {accessory === 'tac' ? null : (
            <>
              <Path d="M76 16 C64 4 58 16 64 24 C68 28 74 22 76 16 Z" fill="#FF6FA5" />
              <Path d="M76 16 C88 4 94 16 88 24 C84 28 78 22 76 16 Z" fill="#FF8FBC" />
              <Circle cx={76} cy={17} r={4.4} fill="#FFD1E3" />
            </>
          )}
        </>
      ) : null}
      <AccessoryShape id={accessory} />
    </Svg>
  );
});

interface Art {
  main: string;
  soft: string;
  eyes: [number, number];
}
const ART: Record<string, Art> = {
  tilki: { main: '#E8592F', soft: '#FFF1E2', eyes: [34, 52] },
  kus: { main: '#5C93F5', soft: '#DCEBFF', eyes: [35, 46] },
  kunduz: { main: '#A66A3C', soft: '#EBC699', eyes: [34, 46] },
  tavsan: { main: '#E6D3E2', soft: '#FFFFFF', eyes: [34, 56] },
  baykus: { main: '#8F72E6', soft: '#FFF4DC', eyes: [33, 48] },
  kurbaga: { main: '#55B84A', soft: '#D5F2B8', eyes: [30, 24] },
  penguen: { main: '#33508F', soft: '#FFFFFF', eyes: [36, 46] },
  kaplumbaga: { main: '#169C92', soft: '#CDE9A8', eyes: [38, 60] },
};

export const SmoothPet = memo(function SmoothPet({ kind, mood, size }: { kind: PetKind; mood: PetMood; size: number }) {
  const id = useId().replace(/:/g, '');
  const art = ART[kind.species] ?? ART.tilki;
  const main = kind.variant ? tintHex(art.main, { hue: kind.variant * 75, chroma: 1 }) : art.main;
  const s = kind.species;
  const [ex, ey] = art.eyes;
  const fill = `url(#${id}p)`;
  const dull = mood === 'asleep' ? 0.8 : mood === 'worried' ? 0.82 : 1;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="-4 -8 108 112">
        <Defs>
          <RadialGradient id={`${id}p`} cx="40%" cy="28%" r="80%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset="0.04" stopColor={main} />
            <Stop offset="1" stopColor={main} />
          </RadialGradient>
        </Defs>
        <G opacity={dull}>
          {s === 'tilki' ? <Path d="M14 48 L10 8 L42 28 Z M86 48 L90 8 L58 28 Z" fill={main} /> : null}
          {s === 'tilki' ? <Path d="M19 36 L17 18 L32 28 Z M81 36 L83 18 L68 28 Z" fill="#4A2018" /> : null}
          {s === 'kunduz' ? <Path d="M12 34 a12 12 0 1 1 22 -10 Z M88 34 a12 12 0 1 0 -22 -10 Z" fill={main} /> : null}
          {s === 'tavsan' ? <Path d="M26 40 C14 4 24 -8 32 -4 C42 2 44 24 42 36 Z M74 40 C86 4 76 -8 68 -4 C58 2 56 24 58 36 Z" fill={main} /> : null}
          {s === 'tavsan' ? <Path d="M30 30 C24 8 28 2 31 4 C36 8 37 22 36 32 Z M70 30 C76 8 72 2 69 4 C64 8 63 22 64 32 Z" fill="#FFA9C2" /> : null}
          {s === 'baykus' ? <Path d="M14 42 L12 8 L40 24 Z M86 42 L88 8 L60 24 Z" fill={main} /> : null}
          {s === 'kus' ? <Path d="M50 14 C46 2 54 -4 60 0 C56 4 56 10 54 14 Z" fill={main} /> : null}
          {s === 'kurbaga' ? <Path d="M12 30 a18 18 0 1 1 36 0 Z M52 30 a18 18 0 1 1 36 0 Z" fill={main} /> : null}
          {s === 'kaplumbaga' ? <Path d="M4 60 C4 14 96 14 96 60 Z" fill={main} /> : null}
          {s === 'kaplumbaga' ? <Path d="M50 26 L64 38 L58 54 L42 54 L36 38 Z M20 46 L34 42 M80 46 L66 42" stroke="#0B6E66" strokeWidth={4} fill="none" strokeLinejoin="round" /> : null}

          {s === 'kaplumbaga' ? (
            <Ellipse cx={50} cy={66} rx={30} ry={26} fill={art.soft} />
          ) : (
            <Path d="M10 56 C10 32 28 18 50 18 C72 18 90 32 90 56 C90 82 72 94 50 94 C28 94 10 82 10 56 Z" fill={fill} />
          )}
          {s === 'tilki' ? <Path d="M10 58 C24 60 36 66 50 86 C64 66 76 60 90 58 C88 82 70 94 50 94 C30 94 12 82 10 58 Z" fill={art.soft} /> : null}
          {s === 'kunduz' ? <Ellipse cx={50} cy={70} rx={25} ry={18} fill={art.soft} /> : null}
          {s === 'penguen' ? <Path d="M50 46 C40 30 20 36 20 60 C20 80 34 92 50 92 C66 92 80 80 80 60 C80 36 60 30 50 46 Z" fill={art.soft} /> : null}
          {s === 'kus' ? <Ellipse cx={50} cy={76} rx={22} ry={16} fill={art.soft} /> : null}
          {s === 'kus' ? <Path d="M8 58 C0 70 4 82 16 82 C20 74 18 64 14 56 Z M92 58 C100 70 96 82 84 82 C80 74 82 64 86 56 Z" fill="#3F73D6" /> : null}
          {s === 'kurbaga' ? <Ellipse cx={50} cy={80} rx={26} ry={12} fill={art.soft} /> : null}
          {s === 'baykus' ? <Circle cx={33} cy={48} r={18} fill={art.soft} /> : null}
          {s === 'baykus' ? <Circle cx={67} cy={48} r={18} fill={art.soft} /> : null}
          {s === 'baykus' ? <Path d="M34 80 L38 85 L42 80 M46 80 L50 85 L54 80 M58 80 L62 85 L66 80" {...line(3)} stroke="#C9B6FF" /> : null}
          {s === 'kurbaga' ? <Circle cx={30} cy={25} r={11} fill="#fff" /> : null}
          {s === 'kurbaga' ? <Circle cx={70} cy={25} r={11} fill="#fff" /> : null}

          {[ex, 100 - ex].map((x, i) => {
            const out = i === 0 ? -1 : 1;
            if (mood === 'joy') return <Path key={x} d={`M${x - 7} ${ey + 3} Q${x} ${ey - 9} ${x + 7} ${ey + 3}`} {...line(4.6)} />;
            if (mood === 'asleep') return <Path key={x} d={`M${x - 7} ${ey} Q${x} ${ey + 5} ${x + 7} ${ey}`} {...line(4)} />;
            return (
              <G key={x}>
                <Ellipse cx={x} cy={ey} rx={5.6} ry={mood === 'happy' ? 7.4 : 6.2} fill={INK} />
                <Circle cx={x - 1.8} cy={ey - 2.6} r={2} fill="#fff" />
                {mood === 'worried' ? <Path d={`M${x - out * 8} ${ey - 13} L${x + out * 7} ${ey - 8}`} {...line(3.4)} /> : null}
              </G>
            );
          })}

          {s === 'kus' || s === 'baykus' || s === 'penguen' ? <Path d={`M42 ${ey + 10} Q50 ${ey + 5} 58 ${ey + 10} Q54 ${ey + 20} 50 ${ey + 20} Q46 ${ey + 20} 42 ${ey + 10} Z`} fill="#FFB02E" /> : null}
          {s === 'tilki' ? <Ellipse cx={50} cy={80} rx={6} ry={4.6} fill={INK} /> : null}
          {s === 'kunduz' ? <Ellipse cx={50} cy={62} rx={7} ry={5} fill={INK} /> : null}
          {s === 'kunduz' ? <Path d="M45 76 h10 v9 h-10 Z" fill="#fff" stroke="#C9A37A" strokeWidth={1.4} /> : null}
          {s === 'tavsan' ? <Path d="M46 68 Q50 66 54 68 Q52 73 50 73 Q48 73 46 68 Z" fill="#FF8FB0" /> : null}
          {s === 'tavsan' ? <Path d={mood === 'worried' ? 'M43 82 Q50 77 57 82' : 'M43 77 Q50 84 57 77'} {...line(3)} /> : null}
          {s === 'kurbaga' ? <Path d={mood === 'worried' ? 'M28 66 Q50 56 72 66' : 'M26 58 Q50 76 74 58'} {...line(4)} /> : null}
          {s === 'kaplumbaga' ? <Path d={mood === 'worried' ? 'M42 80 Q50 75 58 80' : 'M41 76 Q50 83 59 76'} {...line(3)} /> : null}
          <Ellipse cx={38} cy={s === 'kaplumbaga' ? 30 : 30} rx={14} ry={6} fill="#fff" fillOpacity={0.28} transform="rotate(-18 38 30)" />
        </G>
        {mood === 'worried' ? <Path d="M92 30 C87 38 87 45 92 45 C97 45 97 38 92 30 Z" fill="#7FD8F5" /> : null}
        {mood === 'asleep' ? <Path d="M78 -4 h14 l-14 14 h14" {...line(4)} stroke="#BFE6FF" /> : null}
        {mood === 'joy' ? <Path d="M4 6 l2.5 6 l6 2.500 l-6 2.500 l-2.500 6 l-2.500 -6 l-6 -2.500 l6 -2.500 Z" fill="#FFE08A" /> : null}
      </Svg>
    </View>
  );
});

/** Görünüme göre pet çizimi: piksel ya da pürüzsüz. `px`: piksel boyu (12 piksellik ızgara). */
export function PetArt({ pet, px }: { pet: { kind: PetKind; mood: PetMood }; px: number }) {
  const t = useTheme();
  const grid = usePetGrid(pet);
  return t.look === 'glass' ? <SmoothPet kind={pet.kind} mood={pet.mood} size={px * 12} /> : <PixelSprite grid={grid} size={px} />;
}

const COIN = coinGrid();
export function CoinArt({ px = 2 }: { px?: number }) {
  const t = useTheme();
  if (t.look !== 'glass') return <PixelSprite grid={COIN} size={px} />;
  const d = px * 9;
  return (
    <Svg width={d} height={d} viewBox="0 0 20 20">
      <Circle cx={10} cy={10} r={9.4} fill="#D98A00" />
      <Circle cx={10} cy={9.4} r={8.6} fill="#FFC23D" />
      <Circle cx={10} cy={9.4} r={5.8} fill="none" stroke="#E59A12" strokeWidth={1.4} />
      <Path d="M5 6.5 A6.500 6.500 0 0 1 10 3" stroke="#FFF3C4" strokeWidth={1.8} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

const WOOD = { wood: ['#C98A4B', '#8F5626', '#FFC23D'], silver: ['#D9E2EA', '#8C9BA8', '#2DD4BF'], gold: ['#FFD25E', '#D08A00', '#E2512E'] } as const;
export function ChestArt({ kind, open, size }: { kind: keyof typeof WOOD; open: boolean; size: number }) {
  const [a, b, lock] = WOOD[kind];
  return (
    <Svg width={size} height={size * 0.875} viewBox="0 0 64 56">
      {open ? <Path d="M6 22 Q6 4 32 4 Q58 4 58 22 L58 26 L6 26 Z" fill={b} /> : <Path d="M4 28 Q4 10 32 10 Q60 10 60 28 Z" fill={a} />}
      {open ? <Ellipse cx={32} cy={28} rx={25} ry={7} fill="#FFD95A" /> : <Path d="M9 25 Q11 14 32 13" stroke="#fff" strokeOpacity={0.5} strokeWidth={2.5} fill="none" strokeLinecap="round" />}
      <Path d="M4 28 H60 V48 Q60 53 55 53 H9 Q4 53 4 48 Z" fill={a} />
      <Path d="M4 28 H60 V33 H4 Z" fill={b} />
      <Path d="M4 46 H60 V48 Q60 53 55 53 H9 Q4 53 4 48 Z" fill={b} fillOpacity={0.55} />
      <Path d="M26 27 h12 v9 q0 5 -6 6 q-6 -1 -6 -6 Z" fill={lock} />
      <Circle cx={32} cy={33} r={2.2} fill="#3A1A0C" />
    </Svg>
  );
}
