// Su dünyasının çizimleri: ana karakter (su perisi) ve ilgi alanı deniz canlıları. Saydam, parlak, aqua tonlarda vektör.
// Yüz ayrı katmandadır: ruh hali değişince yalnızca yüz yumuşakça karışır, gövde ve yüzgeçler kesintisiz oynar.
// Hareket (yüzüş, uyku, bitkinlik) src/components/aquarium.tsx'te; buradaki canlanma yalnızca transform (yüzgeç, kuyruk).

import { memo, type ReactNode, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

import { Morph } from '@/pixel/morph';
import type { FaceOverride } from '@/shared/aquarium';
import type { CatMood } from '@/shared/game';
import { tintHex } from '@/shared/palette';
import type { PetKind, PetMood, Species } from '@/shared/pets';

const VB = '-8 -8 116 116';
const INK = '#0E2C5E';
const n = (v: number) => Math.round(v * 10) / 10;
/** Çizim noktasının katmandaki yüzde yeri (dönme ekseni için) */
const at = (x: number, y: number) => `${n(((x + 8) / 116) * 100)}% ${n(((y + 8) / 116) * 100)}%`;

function leaf(ax: number, ay: number, tx: number, ty: number, w: number) {
  const mx = (ax + tx) / 2;
  const my = (ay + ty) / 2;
  const dx = tx - ax;
  const dy = ty - ay;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * w;
  const ny = (dx / len) * w;
  return {
    body: `M${ax} ${ay} Q${n(mx + nx)} ${n(my + ny)} ${tx} ${ty} Q${n(mx - nx)} ${n(my - ny)} ${ax} ${ay} Z`,
    rib: `M${ax} ${ay} Q${n(mx + nx * 0.2)} ${n(my + ny * 0.2)} ${n(ax + dx * 0.86)} ${n(ay + dy * 0.86)}`,
  };
}

function Leaf({ d, fill, rib }: { d: ReturnType<typeof leaf>; fill: string; rib: string }) {
  return (
    <>
      <Path d={d.body} fill={fill} />
      <Path d={d.rib} stroke={rib} strokeWidth={1.2} strokeOpacity={0.7} strokeLinecap="round" fill="none" />
    </>
  );
}

const stroke = (color: string, w: number) => ({ stroke: color, strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }) as const;

const swing = (deg: number) =>
  ({ '0%': { transform: [{ rotate: '0deg' }] }, '50%': { transform: [{ rotate: `${deg}deg` }] }, '100%': { transform: [{ rotate: '0deg' }] } }) as const;
const SWAY = {
  '0%': { transform: [{ rotate: '-5deg' }] },
  '50%': { transform: [{ rotate: '5deg' }] },
  '100%': { transform: [{ rotate: '-5deg' }] },
} as const;
const LEAF_L = swing(-9);
const LEAF_R = swing(9);

/** Canlanan katman: yüzgeç ya da kuyruk, kendi ekseni çevresinde. Uykuda yerinde durur (sıçramaz). */
function Layer({ size, anim, seconds, origin, paused, children }: { size: number; anim: object | null; seconds: number; origin: string; paused: boolean; children: ReactNode }) {
  return (
    <Animated.View
      style={[
        { position: 'absolute', left: 0, top: 0, width: size, height: size, transformOrigin: origin },
        anim && {
          animationName: anim,
          animationDuration: `${seconds}s`,
          animationIterationCount: 'infinite',
          animationTimingFunction: 'ease-in-out',
          animationPlayState: paused ? 'paused' : 'running',
        },
      ]}>
      {children}
    </Animated.View>
  );
}

// ── Ana karakter: su perisi ─────────────────────────────────────────────────

interface Coat {
  hi: string;
  mid: string;
  deep: string;
  spot: string;
  spot2: string;
  leafA: string;
  leafB: string;
  tip: string;
}
const BASE_COAT: Coat = { hi: '#F2FFFE', mid: '#8EE9E5', deep: '#22A3C0', spot: '#FF8A3D', spot2: '#FFB46B', leafA: '#B2EEA6', leafB: '#3DAA62', tip: '#FFC94D' };
/** Marketteki "post"lar ana karakterin renk takımı olur (fiyat ve çarpanları değişmedi). */
export const SPRITE_COATS: Record<string, Coat> = {
  gece: { hi: '#E6EAFF', mid: '#97A3F2', deep: '#3B47A8', spot: '#FFD36B', spot2: '#FFF0A8', leafA: '#A6E8D6', leafB: '#2E9A8A', tip: '#FFF3B0' },
  kar: { hi: '#FFFFFF', mid: '#E2F4FF', deep: '#94C2E3', spot: '#7FC8FF', spot2: '#B8E2FF', leafA: '#D6F7E6', leafB: '#78CDA2', tip: '#C6ECFF' },
  altin: { hi: '#FFF9DA', mid: '#FFD966', deep: '#D49A00', spot: '#FF6A1A', spot2: '#FF9A4D', leafA: '#BDE895', leafB: '#5EAA3A', tip: '#FFFFFF' },
};

const BODY = 'M50 17 C71 17 84 31 84 47 C84 60 76 68 67 72 C66 81 59 87 50 87 C41 87 34 81 33 72 C24 68 16 60 16 47 C16 31 29 17 50 17 Z';
const SIDE_L = [leaf(22, 45, 3, 29, 8.5), leaf(21, 52, 5, 59, 5.5)];
const SIDE_R = [leaf(78, 45, 97, 29, 8.5), leaf(79, 52, 95, 59, 5.5)];
const ARMS = [leaf(36, 74, 26, 84, 4.5), leaf(64, 74, 74, 84, 4.5)];
const TAIL = [leaf(53, 83, 79, 96, 9), leaf(50, 84, 61, 100, 5.5)];

export type SpriteFace = CatMood | 'sleep' | 'tired';

export interface SpriteProps {
  mood: CatMood;
  /** Uyku ya da bitkinlik ruh halinin önüne geçer */
  face?: FaceOverride;
  size: number;
  girl?: boolean;
  /** Market postu (gece, kar, altin) */
  coat?: string;
  /** Market aksesuarı (atki, gozluk, tac) */
  accessory?: string;
  /** Yüzgeç ve geçiş canlanması kapalı (market kartı, hareket azaltma) */
  still?: boolean;
}

export const WaterSprite = memo(function WaterSprite({ mood, face = null, size, girl = false, coat, accessory, still = true }: SpriteProps) {
  const id = useId().replace(/:/g, '');
  const c = (coat && SPRITE_COATS[coat]) || BASE_COAT;
  const shown: SpriteFace = face ?? mood;
  const paused = face !== null;
  const leafFill = (k: string) => (
    <Defs>
      <LinearGradient id={`${id}${k}`} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor={c.leafA} />
        <Stop offset="1" stopColor={c.leafB} />
      </LinearGradient>
    </Defs>
  );
  return (
    <View style={{ width: size, height: size }}>
      <Layer size={size} anim={still ? null : SWAY} seconds={3.3} origin={at(52, 82)} paused={paused}>
        <Svg width={size} height={size} viewBox={VB}>
          {leafFill('t')}
          {TAIL.map((d, i) => (
            <Leaf key={i} d={d} fill={`url(#${id}t)`} rib={c.leafB} />
          ))}
        </Svg>
      </Layer>
      <Layer size={size} anim={still ? null : LEAF_L} seconds={2.7} origin={at(22, 47)} paused={paused}>
        <Svg width={size} height={size} viewBox={VB}>
          {leafFill('l')}
          {SIDE_L.map((d, i) => (
            <Leaf key={i} d={d} fill={`url(#${id}l)`} rib={c.leafB} />
          ))}
        </Svg>
      </Layer>
      <Layer size={size} anim={still ? null : LEAF_R} seconds={2.9} origin={at(78, 47)} paused={paused}>
        <Svg width={size} height={size} viewBox={VB}>
          {leafFill('r')}
          {SIDE_R.map((d, i) => (
            <Leaf key={i} d={d} fill={`url(#${id}r)`} rib={c.leafB} />
          ))}
        </Svg>
      </Layer>

      <View style={StyleSheet.absoluteFill}>
        <Svg width={size} height={size} viewBox={VB}>
          <Defs>
            <RadialGradient id={`${id}b`} cx="40%" cy="30%" r="75%">
              <Stop offset="0" stopColor={c.hi} />
              <Stop offset="0.45" stopColor={c.mid} />
              <Stop offset="1" stopColor={c.deep} />
            </RadialGradient>
            <RadialGradient id={`${id}g`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#FFFDE6" />
              <Stop offset="0.45" stopColor={c.tip} />
              <Stop offset="1" stopColor={c.tip} stopOpacity={0} />
            </RadialGradient>
            {leafFill('a')}
          </Defs>
          {/* Antenler */}
          <Path d="M42 20 C40 12 36 8 31 6 M58 20 C60 12 64 8 69 6" {...stroke(c.deep, 2.2)} />
          <Circle cx={31} cy={6} r={6} fill={`url(#${id}g)`} />
          <Circle cx={69} cy={6} r={6} fill={`url(#${id}g)`} />
          <Circle cx={31} cy={6} r={2.6} fill="#FFFBE0" />
          <Circle cx={69} cy={6} r={2.6} fill="#FFFBE0" />
          {/* Gövde: saydam, içten parlayan */}
          <Path d={BODY} fill={`url(#${id}b)`} fillOpacity={0.94} />
          <Ellipse cx={50} cy={74} rx={13} ry={10} fill="#FFFFFF" fillOpacity={0.26} />
          {ARMS.map((d, i) => (
            <Leaf key={i} d={d} fill={`url(#${id}a)`} rib={c.leafB} />
          ))}
          {/* Koi benekleri */}
          <Path d="M60 21 C67 20 73 25 72 31 C70 35 64 34 61 31 C58 28 56 23 60 21 Z" fill={c.spot} fillOpacity={0.92} />
          <Ellipse cx={29} cy={33} rx={4.5} ry={3.4} fill={c.spot} fillOpacity={0.9} transform="rotate(-30 29 33)" />
          <Circle cx={47} cy={22.5} r={2.3} fill={c.spot2} />
          <Path d="M60 70 C64 69 67 72 65 75 C63 77 59 75 60 70 Z" fill={c.spot} fillOpacity={0.85} />
          {/* Cam parlaklığı */}
          <Ellipse cx={36} cy={29} rx={11} ry={6} fill="#FFFFFF" fillOpacity={0.6} transform="rotate(-28 36 29)" />
          <Circle cx={26} cy={40} r={2.2} fill="#FFFFFF" fillOpacity={0.75} />
          <Path d="M77 40 Q80 47 78 54" {...stroke('#FFFFFF', 2)} strokeOpacity={0.4} />
          <Path d={BODY} {...stroke('#FFFFFF', 1.2)} strokeOpacity={0.45} />
        </Svg>
      </View>

      <View style={StyleSheet.absoluteFill}>
        <Morph id={shown} still={still}>
          {(f) => (
            <Svg width={size} height={size} viewBox={VB}>
              <SpriteFaceArt face={f} girl={girl} lid={c.mid} id={`${id}${f}`} />
            </Svg>
          )}
        </Morph>
      </View>

      {girl || accessory ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width={size} height={size} viewBox={VB}>
            {girl ? <Flower /> : null}
            <SpriteAccessory id={accessory} />
          </Svg>
        </View>
      ) : null}
    </View>
  );
});

const EYES = [38, 62];
const EY = 49;

function BlueEye({ x, y, big, id }: { x: number; y: number; big: boolean; id: string }) {
  const ry = big ? 9.8 : 9.2;
  return (
    <G>
      <Ellipse cx={x} cy={y} rx={8} ry={ry} fill={`url(#${id})`} stroke={INK} strokeWidth={1.2} />
      <Ellipse cx={x} cy={y + 1.2} rx={4} ry={4.8} fill="#0B1F45" />
      <Circle cx={x - 3} cy={y - 3.6} r={2.9} fill="#FFFFFF" />
      <Circle cx={x + 2.6} cy={y + 3.4} r={1.3} fill="#FFFFFF" fillOpacity={0.9} />
      {big ? <Path d={`M${x + 4} ${y - 6} l0.9 2 l2 0.9 l-2 0.9 l-0.9 2 l-0.9 -2 l-2 -0.9 l2 -0.9 Z`} fill="#FFFFFF" /> : null}
    </G>
  );
}

function SpriteFaceArt({ face, girl, lid, id }: { face: SpriteFace; girl: boolean; lid: string; id: string }) {
  const open = face === 'calm' || face === 'happy' || face === 'sad' || face === 'tired';
  const blush = face === 'happy' || face === 'joy' ? 0.6 : girl ? 0.5 : 0.38;
  return (
    <>
      <Defs>
        <RadialGradient id={id} cx="45%" cy="25%" r="85%">
          <Stop offset="0" stopColor="#B4F0FF" />
          <Stop offset="0.5" stopColor="#3A90EA" />
          <Stop offset="1" stopColor="#123E8C" />
        </RadialGradient>
      </Defs>
      <Ellipse cx={27} cy={59} rx={5.6} ry={3.2} fill="#FF8FAB" fillOpacity={blush} />
      <Ellipse cx={73} cy={59} rx={5.6} ry={3.2} fill="#FF8FAB" fillOpacity={blush} />
      {open
        ? EYES.map((x) => <BlueEye key={x} x={x} y={EY} big={face === 'happy'} id={id} />)
        : EYES.map((x) => (
            <Path key={x} d={face === 'joy' ? `M${x - 7} ${EY + 2} Q${x} ${EY - 6} ${x + 7} ${EY + 2}` : `M${x - 7} ${EY + 1} Q${x} ${EY + 6} ${x + 7} ${EY + 1}`} {...stroke(INK, 2.6)} />
          ))}
      {face === 'tired'
        ? EYES.map((x) => (
            <G key={x}>
              <Path d={`M${x - 9} ${EY - 10.5} H${x + 9} V${EY + 0.5} Q${x} ${EY - 1.5} ${x - 9} ${EY + 0.5} Z`} fill={lid} />
              <Path d={`M${x - 8.5} ${EY + 0.5} Q${x} ${EY - 1.5} ${x + 8.5} ${EY + 0.5}`} {...stroke(INK, 1.8)} />
            </G>
          ))
        : null}
      {face === 'sad' ? <Path d={`M${31} ${EY - 12} L${44} ${EY - 15.5} M${69} ${EY - 12} L${56} ${EY - 15.5}`} {...stroke(INK, 2)} /> : null}
      {face === 'sad' ? <Path d="M30 60 C27 65 27 69 30 69 C33 69 33 65 30 60 Z" fill="#9FE4FF" stroke="#5FB8E0" strokeWidth={0.8} /> : null}
      {girl && open && face !== 'tired'
        ? EYES.map((x) => {
            const o = x < 50 ? -1 : 1;
            return <Path key={x} d={`M${x + o * 7} ${EY - 6} L${x + o * 10.5} ${EY - 9} M${x + o * 4.5} ${EY - 8.5} L${x + o * 6.5} ${EY - 12.5}`} {...stroke(INK, 1.6)} />;
          })
        : null}
      {/* Ağız */}
      {face === 'joy' ? (
        <>
          <Path d="M43 61 Q50 61 57 61 Q56 70 50 70 Q44 70 43 61 Z" fill="#A3263A" />
          <Ellipse cx={50} cy={67.4} rx={3.6} ry={2} fill="#FF8597" />
          <Path d="M85 24 l1.6 3.6 l3.6 1.6 l-3.6 1.6 l-1.6 3.6 l-1.6 -3.6 l-3.6 -1.6 l3.6 -1.6 Z" fill="#FFE08A" />
          <Path d="M14 22 l1.1 2.5 l2.5 1.1 l-2.5 1.1 l-1.1 2.5 l-1.1 -2.5 l-2.5 -1.1 l2.5 -1.1 Z" fill="#FFF3C4" />
        </>
      ) : face === 'happy' ? (
        <Path d="M44 62 Q50 68.5 56 62" {...stroke(INK, 2.2)} />
      ) : face === 'calm' ? (
        <Path d="M46 63.5 Q50 66 54 63.5" {...stroke(INK, 2)} />
      ) : face === 'sad' ? (
        <Path d="M45 66 Q50 62 55 66" {...stroke(INK, 2)} />
      ) : face === 'tired' ? (
        <>
          <Path d="M44.5 65 Q47.2 63.2 50 65 Q52.8 66.8 55.5 65" {...stroke(INK, 1.9)} />
          <Path d="M80 30 C77 35 77 39 80 39 C83 39 83 35 80 30 Z" fill="#BFEFFF" stroke="#5FB8E0" strokeWidth={0.8} />
        </>
      ) : (
        <Ellipse cx={50} cy={65} rx={2} ry={1.6} fill="#B4385A" fillOpacity={0.7} />
      )}
    </>
  );
}

function Flower() {
  return (
    <G>
      {[0, 72, 144, 216, 288].map((a) => (
        <Ellipse key={a} cx={27} cy={17.5} rx={4.2} ry={6.4} fill="#FF8FC1" stroke="#F062A0" strokeWidth={0.6} transform={`rotate(${a} 27 23)`} />
      ))}
      <Circle cx={27} cy={23} r={3.4} fill="#FFE17A" />
      <Circle cx={26} cy={22} r={1.1} fill="#FFFFFF" fillOpacity={0.8} />
    </G>
  );
}

/** Market aksesuarları su perisinin üstünde (çizim kutusu: viewBox -8 -8 116 116) */
export function SpriteAccessory({ id }: { id?: string }) {
  return id === 'atki' ? (
    <>
      <Path d="M27 64 Q50 78 73 64 L75 71 Q50 86 25 71 Z" fill="#FF7A1A" />
      <Path d="M58 74 L67 72 L71 89 L62 90 Z" fill="#E65F00" />
      <Path d="M29 67.5 Q50 80.5 71 67.5" {...stroke('#FFB27A', 1.6)} />
      <Path d="M63 90 L62.5 93 M66 89.6 L66 92.6 M69.5 89 L70 92" {...stroke('#E65F00', 1.4)} />
    </>
  ) : id === 'gozluk' ? (
    <G stroke="#14323A" strokeWidth={2.8} fill="#BDF3EE" fillOpacity={0.22}>
      <Circle cx={38} cy={49} r={11.5} />
      <Circle cx={62} cy={49} r={11.5} />
      <Path d="M49.5 48 Q50 46 50.5 48 M26.5 47 L18 44 M73.5 47 L82 44" fill="none" />
    </G>
  ) : id === 'tac' ? (
    <>
      <Path d="M38 22 L35 8 L44 14 L50 5 L56 14 L65 8 L62 22 Q50 18 38 22 Z" fill="#FFC93D" stroke="#B97A00" strokeWidth={1.8} strokeLinejoin="round" />
      <Circle cx={50} cy={14} r={2.6} fill="#2DD4BF" />
      <Circle cx={41} cy={17} r={1.9} fill="#FF6F86" />
      <Circle cx={59} cy={17} r={1.9} fill="#FF6F86" />
    </>
  ) : null;
}

// ── İlgi alanı canlıları ────────────────────────────────────────────────────

interface SeaPal {
  hi: string;
  mid: string;
  deep: string;
  acc: string;
  acc2: string;
  acc3: string;
}
const SEA: Record<Species, SeaPal> = {
  // Ahtapot: mercan taçlı
  tilki: { hi: '#F2FFFE', mid: '#7FE0DA', deep: '#1F9DB0', acc: '#FF7A59', acc2: '#FFB199', acc3: '#E0553A' },
  // Denizatı: yaprak yüzgeçli
  kus: { hi: '#F2FFF8', mid: '#80E4C6', deep: '#1E9E8A', acc: '#FF9A3D', acc2: '#86D47F', acc3: '#3B9A50' },
  // Keşiş yengeç: mercan kabuklu
  kunduz: { hi: '#F0FAFF', mid: '#88D7F3', deep: '#2690C2', acc: '#FF8F6B', acc2: '#FFD7C6', acc3: '#C9503F' },
  // Vatoz: turuncu benekli
  tavsan: { hi: '#EEF9FF', mid: '#72CCF1', deep: '#1F7FC0', acc: '#FF9A3D', acc2: '#FFFFFF', acc3: '#155F9A' },
  // Denizanası
  baykus: { hi: '#FFFFFF', mid: '#BCD9FF', deep: '#7C8CF0', acc: '#FFB3D9', acc2: '#A6C8FF', acc3: '#8F7CF0' },
  // Balon balığı
  kurbaga: { hi: '#F0FFFF', mid: '#88E5EB', deep: '#2AA4BE', acc: '#FF9A3D', acc2: '#FFC48A', acc3: '#1B8AA6' },
  // Yunus
  penguen: { hi: '#EFF9FF', mid: '#7EC7F2', deep: '#2B78C2', acc: '#FF9A3D', acc2: '#E3F7FF', acc3: '#1F5FA6' },
  // Deniz kaplumbağası: kabuğunda bitkiler
  kaplumbaga: { hi: '#F0FFFB', mid: '#8AE1D4', deep: '#2A9F96', acc: '#57C07F', acc2: '#FF8FA3', acc3: '#2C8A55' },
};

interface FaceSpot {
  eyes: [number, number][];
  r: number;
  mouth: [number, number];
  blush: [number, number][];
  sweat: [number, number];
  spark: [number, number];
}
const FACE: Record<Species, FaceSpot> = {
  tilki: { eyes: [[60, 42], [75, 42]], r: 6.2, mouth: [69, 54], blush: [[53, 51], [82, 51]], sweat: [86, 24], spark: [90, 14] },
  kus: { eyes: [[54, 31], [63, 30]], r: 5, mouth: [80, 38.5], blush: [[50, 40], [67, 39]], sweat: [40, 18], spark: [74, 12] },
  kunduz: { eyes: [[62, 39], [77, 39]], r: 4.6, mouth: [70, 68], blush: [[60, 67], [80, 67]], sweat: [52, 28], spark: [90, 30] },
  tavsan: { eyes: [[42, 47], [58, 47]], r: 4.6, mouth: [50, 56], blush: [[35, 53], [65, 53]], sweat: [68, 28], spark: [86, 24] },
  baykus: { eyes: [[42, 40], [58, 40]], r: 5.2, mouth: [50, 49], blush: [[33, 46], [67, 46]], sweat: [78, 22], spark: [86, 14] },
  kurbaga: { eyes: [[62, 45], [76, 45]], r: 6, mouth: [78, 59], blush: [[57, 56], [84, 55]], sweat: [40, 18], spark: [88, 20] },
  penguen: { eyes: [[72, 44]], r: 5, mouth: [88, 54.5], blush: [[76, 52]], sweat: [62, 20], spark: [94, 28] },
  kaplumbaga: { eyes: [[81, 47], [90, 47]], r: 4.4, mouth: [89, 56], blush: [[78, 55], [95, 54]], sweat: [70, 30], spark: [96, 30] },
};

const TENTACLES = [
  'M32 58 C24 66 18 74 11 72 C6 70 8 64 13 66',
  'M42 63 C40 76 35 86 27 88 C22 89 21 83 26 82',
  'M54 65 C55 78 53 88 47 93',
  'M65 62 C71 74 77 82 85 82 C89 82 89 77 85 77',
  'M74 55 C83 60 90 61 95 57',
];
const HORSE_FIN = [leaf(44, 52, 25, 45, 7), leaf(44, 60, 27, 64, 6)];
const HORSE_CREST = [leaf(50, 22, 46, 10, 3.5), leaf(55, 22, 58, 11, 3.5)];
const PUFF_FINS = [leaf(44, 24, 36, 14, 4), leaf(54, 60, 42, 72, 5)];
const TURTLE_BACK = leaf(26, 64, 8, 74, 7);
const TURTLE_FRONT = leaf(62, 64, 76, 84, 8);
const TURTLE_SPRIGS = [leaf(31, 14, 25, 10, 2.5), leaf(46, 12, 52, 8, 2.5)];
const SPIKES = (() => {
  let d = '';
  for (let a = -160; a <= 160; a += 22) {
    if (a > -35 && a < 35) continue; // yüzün önü
    const r = (deg: number, rad: number) => [52 + Math.cos((deg * Math.PI) / 180) * rad, 52 + Math.sin((deg * Math.PI) / 180) * rad];
    const [x1, y1] = r(a - 6, 28.5);
    const [x2, y2] = r(a, 36);
    const [x3, y3] = r(a + 6, 28.5);
    d += `M${n(x1)} ${n(y1)} L${n(x2)} ${n(y2)} L${n(x3)} ${n(y3)} Z `;
  }
  return d;
})();

function SeaBody({ s, p, id }: { s: Species; p: SeaPal; id: string }) {
  const fill = `url(#${id}b)`;
  const gloss = (cx: number, cy: number, rx: number, ry: number, rot: number) => (
    <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#FFFFFF" fillOpacity={0.55} transform={`rotate(${rot} ${cx} ${cy})`} />
  );
  switch (s) {
    case 'tilki':
      return (
        <>
          {TENTACLES.map((d) => (
            <G key={d}>
              <Path d={d} {...stroke(p.deep, 10)} />
              <Path d={d} {...stroke(p.mid, 7)} />
              <Path d={d} {...stroke(p.hi, 2)} strokeOpacity={0.5} />
            </G>
          ))}
          <Ellipse cx={54} cy={40} rx={30} ry={27} fill={fill} fillOpacity={0.95} />
          <G {...stroke(p.acc, 4.2)}>
            <Path d="M40 18 L35 5 M37 11 L29 7 M42 16 L47 3 M45 9 L53 6 M48 17 L56 9" />
          </G>
          {[[35, 5], [29, 7], [47, 3], [53, 6], [56, 9]].map(([x, y]) => (
            <Circle key={x} cx={x} cy={y} r={2.6} fill={p.acc2} />
          ))}
          <Circle cx={40} cy={34} r={2.6} fill={p.acc2} />
          <Circle cx={46} cy={26} r={1.8} fill={p.acc2} />
          <Circle cx={76} cy={29} r={2.2} fill={p.acc2} />
          <Circle cx={35} cy={45} r={1.6} fill={p.acc2} />
          {gloss(44, 26, 10, 5, -25)}
        </>
      );
    case 'kus':
      return (
        <>
          <Path d="M46 72 C40 86 46 97 58 95 C67 93 65 82 57 84 C51 86 53 92 57 90" {...stroke(p.deep, 10)} />
          <Path d="M46 72 C40 86 46 97 58 95 C67 93 65 82 57 84 C51 86 53 92 57 90" {...stroke(p.mid, 7)} />
          {HORSE_FIN.map((d, i) => (
            <Leaf key={i} d={d} fill={p.acc2} rib={p.acc3} />
          ))}
          <Path d="M52 21 C66 21 73 33 67 46 C75 54 73 70 61 77 C53 81 42 77 42 67 C42 59 48 53 46 47 C40 40 42 23 52 21 Z" fill={fill} fillOpacity={0.95} />
          <Path d="M63 51 Q67 55 65 60 M61 60 Q65 64 63 69" {...stroke(p.hi, 1.8)} strokeOpacity={0.75} />
          <Path d="M64 29 L84 31 Q89 33.5 84 36 L64 38 Z" fill={p.mid} stroke={p.deep} strokeWidth={0.8} />
          {HORSE_CREST.map((d, i) => (
            <Leaf key={i} d={d} fill={p.acc2} rib={p.acc3} />
          ))}
          <Circle cx={56} cy={49} r={2.2} fill={p.acc} />
          <Circle cx={60} cy={63} r={1.8} fill={p.acc} />
          <Circle cx={50} cy={40} r={1.5} fill={p.acc} />
          {gloss(51, 25, 6, 3.4, -20)}
        </>
      );
    case 'kunduz':
      return (
        <>
          <Defs>
            <RadialGradient id={`${id}s`} cx="35%" cy="30%" r="80%">
              <Stop offset="0" stopColor={p.acc2} />
              <Stop offset="0.55" stopColor={p.acc} />
              <Stop offset="1" stopColor={p.acc3} />
            </RadialGradient>
          </Defs>
          <Path d="M60 74 Q53 80 50 89 M68 76 Q64 83 63 91 M76 74 Q81 80 80 89" {...stroke(p.deep, 4)} />
          <Path d="M16 62 C8 40 24 17 46 19 C65 21 71 40 65 56 C59 72 33 78 16 62 Z" fill={`url(#${id}s)`} />
          <Path d="M44 33 C53 35 55 46 48 50 C41 54 35 47 39 41 C42 37 48 41 46 45" {...stroke(p.acc3, 2.4)} />
          <Path d="M22 52 Q30 60 42 62 M24 36 Q20 46 24 54" {...stroke(p.acc3, 1.6)} strokeOpacity={0.6} />
          {gloss(33, 29, 8, 4.5, -30)}
          <Ellipse cx={68} cy={65} rx={18} ry={12.5} fill={fill} fillOpacity={0.96} />
          <Path d="M64 56 L62 43 M75 56 L77 43" {...stroke(p.mid, 3.4)} />
          <Circle cx={62} cy={39} r={6.6} fill={p.hi} stroke={p.deep} strokeWidth={1} />
          <Circle cx={77} cy={39} r={6.6} fill={p.hi} stroke={p.deep} strokeWidth={1} />
          <Path d="M84 58 C95 51 101 63 93 67 C97 69 95 76 89 74 C84 74 82 70 84 66 Z" fill={p.mid} stroke={p.deep} strokeWidth={1.2} />
          <Path d="M81 73 C89 73 91 80 85 82 C81 82 79 78 81 73 Z" fill={p.mid} stroke={p.deep} strokeWidth={1.2} />
          {gloss(62, 60, 6, 2.6, -10)}
        </>
      );
    case 'tavsan':
      return (
        <>
          <Path d="M50 68 C53 80 60 90 70 96" {...stroke(p.deep, 2.6)} />
          <Path d="M50 38 C36 32 20 28 3 38 C13 45 22 53 30 63 C38 59 44 61 50 69 C56 61 62 59 70 63 C78 53 87 45 97 38 C80 28 64 32 50 38 Z" fill={fill} fillOpacity={0.95} />
          <Path d="M41 39 C38 30 42 26 46 33 Z M59 39 C62 30 58 26 54 33 Z" fill={p.deep} />
          <Path d="M8 38 C20 31 34 33 46 38 M54 38 C66 33 80 31 92 38" {...stroke(p.hi, 1.8)} strokeOpacity={0.7} />
          {[[24, 40, 3], [32, 47, 2.2], [76, 40, 3], [68, 47, 2.2], [40, 55, 1.8], [60, 55, 1.8], [17, 44, 1.6], [83, 44, 1.6]].map(([x, y, r]) => (
            <Circle key={`${x}${y}`} cx={x} cy={y} r={r} fill={p.acc} />
          ))}
          {gloss(36, 37, 8, 2.8, -6)}
        </>
      );
    case 'baykus':
      return (
        <>
          <Path d="M36 58 C32 68 40 76 34 88 M45 60 C43 72 49 80 45 94 M55 60 C57 72 51 80 55 94 M64 58 C68 68 60 76 66 88" {...stroke(p.acc2, 3)} strokeOpacity={0.85} />
          <Path d="M50 58 C45 67 55 73 49 84" {...stroke(p.acc, 5)} strokeOpacity={0.7} />
          <Path d="M18 54 C18 30 32 15 50 15 C68 15 82 30 82 54 C76 60 70 55 64 60 C58 55 54 62 50 58 C46 62 42 55 36 60 C30 55 24 60 18 54 Z" fill={fill} fillOpacity={0.88} />
          <Ellipse cx={50} cy={40} rx={19} ry={13} fill="#FFFFFF" fillOpacity={0.22} />
          <Path d="M20 52 C34 46 66 46 80 52" {...stroke(p.hi, 1.6)} strokeOpacity={0.6} />
          <Circle cx={31} cy={33} r={2} fill={p.acc} />
          <Circle cx={68} cy={29} r={2} fill={p.acc} />
          <Circle cx={50} cy={22} r={1.6} fill={p.acc} />
          {gloss(36, 26, 9, 4.5, -30)}
        </>
      );
    case 'kurbaga':
      return (
        <>
          <Path d="M24 52 L7 40 Q3 52 7 64 Z" fill={p.acc2} stroke={p.acc} strokeWidth={1} />
          <Path d="M20 50 L9 44 M20 54 L9 60" {...stroke(p.acc, 1)} strokeOpacity={0.7} />
          <Path d={SPIKES} fill={p.acc3} />
          <Circle cx={52} cy={52} r={30} fill={fill} fillOpacity={0.95} />
          <Ellipse cx={56} cy={66} rx={18} ry={11} fill="#FFFFFF" fillOpacity={0.3} />
          {PUFF_FINS.map((d, i) => (
            <Leaf key={i} d={d} fill={p.acc2} rib={p.acc} />
          ))}
          {[[38, 38, 3], [50, 30, 2.4], [33, 52, 2.6], [44, 46, 1.6], [40, 65, 2]].map(([x, y, r]) => (
            <Circle key={`${x}${y}`} cx={x} cy={y} r={r} fill={p.acc} />
          ))}
          {gloss(42, 34, 9, 5, -30)}
        </>
      );
    case 'penguen':
      return (
        <>
          <Path d="M17 40 C9 33 3 29 -2 33 C4 38 8 42 12 44 C6 48 2 54 0 58 C8 56 14 52 19 48 Z" fill={p.deep} />
          <Path d="M46 29 C50 19 58 12 63 14 C58 20 58 26 60 31 Z" fill={p.deep} />
          <Path d="M14 46 C24 30 46 24 66 30 C80 34 90 44 97 52 C91 56 83 58 75 60 C56 66 30 64 14 46 Z" fill={fill} fillOpacity={0.95} />
          <Path d="M30 56 C46 63 66 62 86 56 C72 64 46 68 30 56 Z" fill={p.acc2} fillOpacity={0.9} />
          <Path d="M57 60 C59 70 53 78 47 80 C49 72 49 66 51 60 Z" fill={p.deep} fillOpacity={0.92} />
          {gloss(46, 34, 12, 3.8, -8)}
        </>
      );
    case 'kaplumbaga':
      return (
        <>
          <Defs>
            <RadialGradient id={`${id}s`} cx="40%" cy="25%" r="80%">
              <Stop offset="0" stopColor="#C7F2C9" />
              <Stop offset="0.5" stopColor={p.acc} />
              <Stop offset="1" stopColor={p.acc3} />
            </RadialGradient>
          </Defs>
          <Leaf d={TURTLE_BACK} fill={p.mid} rib={p.deep} />
          <Circle cx={84} cy={50} r={13} fill={fill} />
          <Path d="M33 25 C29 17 33 10 29 3 M45 21 C45 13 49 9 47 2" {...stroke('#2E9E5A', 2.7)} />
          {TURTLE_SPRIGS.map((d, i) => (
            <Leaf key={i} d={d} fill="#46B56A" rib="#2E9E5A" />
          ))}
          <Path d="M60 23 L58 14 M59 18 L64 12 M58 17 L54 13" {...stroke(p.acc2, 2.4)} />
          <Path d="M13 60 C13 34 32 21 49 21 C67 21 80 35 80 58 C70 64 26 66 13 60 Z" fill={`url(#${id}s)`} />
          <Path d="M37 33 L49 29 L61 33 L63 45 L49 51 L35 45 Z M23 50 L35 45 M63 45 L75 51 M49 51 L49 60 M37 33 L30 27 M61 33 L68 27" {...stroke(p.acc3, 1.8)} strokeOpacity={0.75} />
          <Path d="M13 60 C30 68 66 66 80 58" {...stroke('#C7F2C9', 4)} />
          <Leaf d={TURTLE_FRONT} fill={p.mid} rib={p.deep} />
          {gloss(36, 30, 9, 4, -20)}
          <Circle cx={80} cy={44} r={3} fill="#FFFFFF" fillOpacity={0.5} />
        </>
      );
  }
}

const FishMoodFace = memo(function FishMoodFace({ s, mood, tired, lid }: { s: Species; mood: PetMood; tired: boolean; lid: string }) {
  const f = FACE[s];
  const { r } = f;
  const shown = tired ? 'tired' : mood;
  const closed = shown === 'joy' || shown === 'asleep';
  const m = r * 0.9;
  const [mx, my] = f.mouth;
  return (
    <>
      {shown === 'joy' || shown === 'happy'
        ? f.blush.map(([x, y]) => <Ellipse key={x} cx={x} cy={y} rx={r * 0.72} ry={r * 0.42} fill="#FF8FAB" fillOpacity={0.55} />)
        : null}
      {f.eyes.map(([x, y], i) => {
        if (closed)
          return (
            <Path
              key={x}
              d={shown === 'joy' ? `M${n(x - r)} ${n(y + r * 0.3)} Q${x} ${n(y - r * 1.1)} ${n(x + r)} ${n(y + r * 0.3)}` : `M${n(x - r)} ${y} Q${x} ${n(y + r * 0.8)} ${n(x + r)} ${y}`}
              {...stroke(INK, r * 0.5)}
            />
          );
        const ry = shown === 'happy' ? r * 1.08 : r;
        const inner = f.eyes.length === 1 ? 1 : i === 0 ? 1 : -1;
        return (
          <G key={x}>
            <Ellipse cx={x} cy={y} rx={r * 0.86} ry={ry} fill="#123A73" />
            <Ellipse cx={x} cy={y + r * 0.32} rx={r * 0.58} ry={r * 0.5} fill="#3D8EE6" fillOpacity={0.85} />
            <Circle cx={x - r * 0.32} cy={y - r * 0.38} r={r * 0.36} fill="#FFFFFF" />
            <Circle cx={x + r * 0.3} cy={y + r * 0.36} r={r * 0.16} fill="#FFFFFF" />
            {shown === 'tired' ? (
              <>
                <Path d={`M${n(x - r * 1.05)} ${n(y - r * 1.25)} H${n(x + r * 1.05)} V${n(y + r * 0.05)} Q${x} ${n(y - r * 0.3)} ${n(x - r * 1.05)} ${n(y + r * 0.05)} Z`} fill={lid} />
                <Path d={`M${n(x - r)} ${n(y + r * 0.05)} Q${x} ${n(y - r * 0.3)} ${n(x + r)} ${n(y + r * 0.05)}`} {...stroke(INK, r * 0.3)} />
              </>
            ) : null}
            {shown === 'worried' ? (
              <Path d={`M${n(x - inner * r * 0.9)} ${n(y - r * 1.35)} L${n(x + inner * r * 0.8)} ${n(y - r * 1.75)}`} {...stroke(INK, r * 0.32)} />
            ) : null}
          </G>
        );
      })}
      {shown === 'joy' ? (
        <>
          <Path d={`M${n(mx - m)} ${n(my - m * 0.2)} Q${mx} ${n(my - m * 0.2)} ${n(mx + m)} ${n(my - m * 0.2)} Q${n(mx + m * 0.9)} ${n(my + m * 0.95)} ${mx} ${n(my + m * 0.95)} Q${n(mx - m * 0.9)} ${n(my + m * 0.95)} ${n(mx - m)} ${n(my - m * 0.2)} Z`} fill="#A3263A" />
          <Ellipse cx={mx} cy={my + m * 0.6} rx={m * 0.45} ry={m * 0.25} fill="#FF8597" />
        </>
      ) : shown === 'happy' ? (
        <Path d={`M${n(mx - m)} ${n(my - m * 0.2)} Q${mx} ${n(my + m * 0.75)} ${n(mx + m)} ${n(my - m * 0.2)}`} {...stroke(INK, r * 0.3)} />
      ) : shown === 'calm' ? (
        <Path d={`M${n(mx - m * 0.6)} ${my} Q${mx} ${n(my + m * 0.4)} ${n(mx + m * 0.6)} ${my}`} {...stroke(INK, r * 0.28)} />
      ) : shown === 'worried' ? (
        <Path d={`M${n(mx - m * 0.6)} ${n(my + m * 0.3)} Q${mx} ${n(my - m * 0.2)} ${n(mx + m * 0.6)} ${n(my + m * 0.3)}`} {...stroke(INK, r * 0.28)} />
      ) : shown === 'tired' ? (
        <Path d={`M${n(mx - m * 0.6)} ${my} Q${n(mx - m * 0.3)} ${n(my - m * 0.25)} ${mx} ${my} Q${n(mx + m * 0.3)} ${n(my + m * 0.25)} ${n(mx + m * 0.6)} ${my}`} {...stroke(INK, r * 0.26)} />
      ) : (
        <Ellipse cx={mx} cy={my} rx={m * 0.3} ry={m * 0.24} fill="#B4385A" fillOpacity={0.6} />
      )}
      {shown === 'worried' || shown === 'tired' ? (
        <Path d={`M${f.sweat[0]} ${f.sweat[1]} c-3 5 -3 9 0 9 c3 0 3 -4 0 -9 Z`} fill="#BFEFFF" stroke="#5FB8E0" strokeWidth={0.8} />
      ) : null}
      {shown === 'joy' ? <Path d={`M${f.spark[0]} ${f.spark[1]} l1.6 3.6 l3.6 1.6 l-3.6 1.6 l-1.6 3.6 l-1.6 -3.6 l-3.6 -1.6 l3.6 -1.6 Z`} fill="#FFE08A" /> : null}
    </>
  );
});

export const SeaCreature = memo(function SeaCreature({ kind, mood, face = null, size, still = true }: { kind: PetKind; mood: PetMood; face?: FaceOverride; size: number; still?: boolean }) {
  const id = useId().replace(/:/g, '');
  const s: Species = SEA[kind.species] ? kind.species : 'tilki';
  const base = SEA[s];
  const tint = (hex: string) => (kind.variant ? tintHex(hex, { hue: kind.variant * 75, chroma: 1 }) : hex);
  const p: SeaPal = kind.variant ? { ...base, hi: tint(base.hi), mid: tint(base.mid), deep: tint(base.deep) } : base;
  const shown: PetMood = face === 'sleep' ? 'asleep' : mood;
  const key = face === 'tired' ? 'tired' : shown;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={VB}>
        <Defs>
          <RadialGradient id={`${id}b`} cx="38%" cy="30%" r="75%">
            <Stop offset="0" stopColor={p.hi} />
            <Stop offset="0.5" stopColor={p.mid} />
            <Stop offset="1" stopColor={p.deep} />
          </RadialGradient>
        </Defs>
        <SeaBody s={s} p={p} id={id} />
      </Svg>
      <View style={StyleSheet.absoluteFill}>
        <Morph id={key} still={still}>
          {(k) => (
            <Svg width={size} height={size} viewBox={VB}>
              <FishMoodFace s={s} mood={k === 'tired' ? shown : (k as PetMood)} tired={k === 'tired'} lid={p.mid} />
            </Svg>
          )}
        </Morph>
      </View>
    </View>
  );
});
