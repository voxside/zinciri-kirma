// Küçük çizimler: ilgi alanı canlısı (her görünümde aynı deniz canlısı), Halka parası ve sandık.
// Ana karakter ve deniz canlılarının kendisi: ./sea-art.tsx

import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

import { PixelSprite } from '@/pixel/pixel-sprite';
import { coinGrid } from '@/pixel/sprites';
import type { PetKind, PetMood } from '@/shared/pets';
import { useTheme } from '@/theme/theme-context';
import { SeaCreature } from './sea-art';

/** İlgi alanı canlısı (küçük resim). `px`: eski 12 piksellik ızgaranın piksel boyu; kartlardaki boyut aynı kalır. */
export function PetArt({ pet, px }: { pet: { kind: PetKind; mood: PetMood }; px: number }) {
  return <SeaCreature kind={pet.kind} mood={pet.mood} size={px * 12} />;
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
