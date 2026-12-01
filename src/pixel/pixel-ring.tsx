// Piksel hazne: metal halka + sıvı + (ön yüzde) kedi ve ilgi alanı petleri.
// Yalnızca transform/opacity canlanır. Kedinin yüzü doluluğa göre dört hal alır.

import { memo, type ReactNode, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, type SharedValue, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { type MetalName, metalOf } from '@/components/chain-metal';
import type { Theme } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import type { Pet } from '@/hooks/use-pets';
import { useCelebration } from '@/lib/celebrate';
import type { CatMood } from '@/shared/game';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { ChainStatus } from '@/types/models';
import { Grid } from './grid';
import { SmoothPet } from '@/glass/creatures';
import { COATS, Halo, KorArt } from '@/glass/wardrobe';
import { useLoadout } from '@/hooks/use-market';
import { Morph } from './morph';
import { PixelSprite, snap } from './pixel-sprite';
import { usePetGrid } from './use-pet-grid';
import { alertGrid, CAT_H, CAT_W, catBlinkGrid, PET_SIZE, SPARK_SIZE, sparkGrid } from './sprites';

/** Halka ızgarası (sanat pikseli) */
export const RING_PX = 83;
export const RING_WIRE_PX = 7;
const C = 41;
const WAVE_W = 24;

/** Sıvı yüzeyinin halka ızgarasındaki satırı. */
export const surfaceAt = (p: number) => 62 - Math.max(0, Math.min(1, p)) * 61;
/** Kedi, haznede petlerden büyük görünsün. */
const CAT_SCALE = 1.4;
const CAT_TOP = 27;
const CAT_BOTTOM = 40;
const catTopAt = (p: number) => Math.max(CAT_TOP, Math.min(CAT_BOTTOM, surfaceAt(p) - 20));

export const PET_SLOTS = 4;
/** i. petin merkeze göre yeri: önce iki yan, sonra üst sıra. */
export function petSpot(i: number, p: number): { x: number; y: number } {
  const top = catTopAt(p);
  const left = i % 2 === 0;
  const dx = i < 2 ? 21 : 13;
  return { x: C + (left ? -dx : dx) - PET_SIZE / 2, y: i < 2 ? Math.min(top + 10, 48) : top - 11 };
}

// Yumuşak salınım: basamak ve ani açma-kapama yok.
const glow = (lo: number, hi: number) => ({ '0%': { opacity: lo }, '50%': { opacity: hi }, '100%': { opacity: lo } });
const glowA = glow(0.15, 0.95);
const glowB = glow(0.95, 0.15);
const glowC = glow(0.65, 1);
const sway = {
  '0%': { transform: [{ scaleY: 0.985 }, { skewX: '-0.9deg' }] },
  '50%': { transform: [{ scaleY: 1.03 }, { skewX: '0.9deg' }] },
  '100%': { transform: [{ scaleY: 0.985 }, { skewX: '-0.9deg' }] },
} as const;
const blink = { '0%': { opacity: 0 }, '95%': { opacity: 0 }, '96%': { opacity: 1 }, '99%': { opacity: 1 }, '100%': { opacity: 0 } } as const;
const loop = (s: number) => ({ animationDuration: `${s}s`, animationIterationCount: 'infinite', animationTimingFunction: 'linear' }) as const;
const easeLoop = (s: number) => ({ ...loop(s), animationTimingFunction: 'ease-in-out' }) as const;

/** İki kare birbirine yumuşakça karışır; hareket kapalıysa ilk kare durur. */
export function Frames({ a, b, size, seconds, still }: { a: Grid; b: Grid; size: number; seconds: number; still: boolean }) {
  return (
    <>
      <Animated.View style={!still && { animationName: glowA, ...easeLoop(seconds) }}>
        <PixelSprite grid={a} size={size} />
      </Animated.View>
      {still ? null : (
        <Animated.View style={[StyleSheet.absoluteFill, { animationName: glowB, ...easeLoop(seconds) }]}>
          <PixelSprite grid={b} size={size} />
        </Animated.View>
      )}
    </>
  );
}

/** Alev: tek resim, tabanından hafifçe salınır (yanıp sönmez). */
export function Sway({ grid, size, still }: { grid: Grid; size: number; still: boolean }) {
  return (
    <Animated.View style={[{ transformOrigin: 'bottom' }, !still && { animationName: sway, ...easeLoop(3.4) }]}>
      <PixelSprite grid={grid} size={size} />
    </Animated.View>
  );
}

function Bob({ u, seconds, depth = 1, still, children }: { u: number; seconds: number; depth?: number; still: boolean; children: ReactNode }) {
  const name = useMemo(
    () => ({ '0%': { transform: [{ translateY: 0 }] }, '50%': { transform: [{ translateY: u * depth * 0.9 }] }, '100%': { transform: [{ translateY: 0 }] } }),
    [u, depth],
  );
  return <Animated.View style={!still && { animationName: name, ...easeLoop(seconds) }}>{children}</Animated.View>;
}

function liquid(t: Theme, variant: 'front' | 'back', status: ChainStatus): [string, string, string] {
  if (variant === 'back') return ['#A5F3E8', t.primary, t.primaryDeep];
  if (status === 'saved') return ['#FFFFFF', t.silver, t.silverDeep];
  return ['#FFC58A', t.accent, t.accentDeep];
}

const CAT_BEAT: Record<CatMood, number> = { sad: 5.6, calm: 4.4, happy: 3.4, joy: 2.6 };

interface Props {
  u: number;
  progress: number;
  status: ChainStatus;
  variant: 'front' | 'back';
  active: boolean;
  mood?: CatMood;
  pets?: Pet[];
}

export const PixelRing = memo(function PixelRing({ u, progress, status, variant, active, mood, pets = [] }: Props) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  const still = reduced || !active;
  const [c0, c1, c2] = liquid(t, variant, status);
  const metal: MetalName = status === 'full' ? 'gold' : status === 'saved' ? 'silver' : 'steel';

  const p = useSharedValue(progress);
  const pulse = useSharedValue(1);
  useEffect(() => {
    p.set(reduced ? progress : withTiming(progress, { duration: 750, easing: Easing.out(Easing.cubic) }));
  }, [progress, reduced, p]);

  const { seq, kind } = useCelebration();
  const last = useRef(seq);
  useEffect(() => {
    if (seq === last.current) return;
    last.current = seq;
    if (!active || reduced) return;
    const big = kind === 'day' || kind === 'saved';
    pulse.set(withSequence(withTiming(big ? 0.97 : 0.99, { duration: 140 }), withSpring(1, { damping: 14, stiffness: 120 })));
  }, [seq, kind, active, reduced, pulse]);

  const ring = useMemo(() => {
    const m = metalOf(t, metal);
    const g = new Grid(RING_PX, RING_PX);
    g.ring(C, C, 41.4, 41.4, RING_WIRE_PX, (dx, dy, edge) => {
      if (edge) return m.edge;
      const r = Math.hypot(dx, dy);
      const lit = (dx + dy) / Math.max(1, r);
      const band = r > 38.5 ? 0.35 : r < 36.5 ? -0.35 : 0;
      const v = -lit * 0.7 + band;
      return v > 0.75 ? m.stops[2] : v > 0.1 ? m.stops[1] : v > -0.65 ? m.stops[3] : m.stops[0];
    });
    return g;
  }, [t, metal]);
  const wave = useMemo(() => {
    const g = new Grid(WAVE_W * 5, 5);
    for (let x = 0; x < g.w; x++) {
      const top = [2, 1, 1, 0, 0, 1, 1, 2][Math.floor((x % WAVE_W) / 3)];
      for (let y = top; y < 5; y++) g.set(x, y, y === top ? c0 : c1);
    }
    return g;
  }, [c0, c1]);
  // Sıvının içinde seyrek kabarcıklar
  const bubbles = useMemo(() => {
    const g = new Grid(72, 72);
    for (let i = 0; i < 16; i++) g.set((i * 29 + 7) % 70, 6 + ((i * 17) % 60), i % 3 ? c0 : c2);
    return g;
  }, [c0, c2]);

  const level = useAnimatedStyle(() => ({
    transform: [{ translateY: (62 - Math.max(0, Math.min(1, p.get())) * 61 - 6) * u }],
  }));
  const body = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() }] }));
  const slide = useMemo(() => ({ from: { transform: [{ translateX: 0 }] }, to: { transform: [{ translateX: -WAVE_W * u }] } }), [u]);

  return (
    <Animated.View
      style={[{ width: RING_PX * u, height: RING_PX * u }, body]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={variant === 'front' ? `Günün halkası${mood ? `, kedi ${MOOD_TEXT[mood]}` : ''}` : 'Güne özel görevler halkası'}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}>
      <View style={[styles.vessel, { left: 5 * u, top: 5 * u, width: 73 * u, height: 73 * u, borderRadius: 37 * u }]}>
        <Animated.View style={[styles.level, { height: 80 * u }, level]}>
          <Animated.View style={!still && { animationName: slide, ...loop(5.2) }}>
            <PixelSprite grid={wave} size={u} />
          </Animated.View>
          <View style={{ height: 76 * u, marginTop: -u * 0.5, backgroundColor: c1 }}>
            <PixelSprite grid={bubbles} size={u} />
          </View>
        </Animated.View>
      </View>

      {variant === 'front' && mood ? (
        <>
          {pets.slice(0, PET_SLOTS).map((pet, i) => (
            <PetFloat key={pet.interest.id} pet={pet} i={i} u={u} p={p} still={still} />
          ))}
          <Cat mood={mood} u={u} p={p} still={still} />
        </>
      ) : null}

      <PixelSprite grid={ring} size={u} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
});

const MOOD_TEXT: Record<CatMood, string> = { sad: 'üzgün', calm: 'sakin', happy: 'mutlu', joy: 'çok sevinçli' };

export function Cat({ mood, u, p, still }: { mood: CatMood; u: number; p: SharedValue<number>; still: boolean }) {
  const t = useTheme();
  const c = snap(u * CAT_SCALE);
  const { character, glow: shine } = useLoadout();
  const coat = character ? COATS[character.id] : undefined;
  const lids = useMemo(() => catBlinkGrid(mood, coat?.o), [mood, coat]);
  const sparks = useMemo(() => {
    const colors = [t.mode === 'night' ? '#FFD36B' : '#FFF1BF', '#2DD4BF', '#FFFFFF'];
    return [sparkGrid(0, colors), sparkGrid(1, colors)] as const;
  }, [t.mode]);
  const float = useAnimatedStyle(() => {
    const surface = 62 - Math.max(0, Math.min(1, p.get())) * 61;
    return { transform: [{ translateY: Math.max(CAT_TOP, Math.min(CAT_BOTTOM, surface - 20)) * u }] };
  });
  return (
    <Animated.View nativeID="zk-kor" style={[{ position: 'absolute', top: 0, left: (C + 0.5) * u - (CAT_W / 2) * c, width: CAT_W * c, height: CAT_H * c }, float]} pointerEvents="none">
      {mood === 'joy' && t.look !== 'glass' ? (
        <View style={{ position: 'absolute', left: (CAT_W * c - SPARK_SIZE * u) / 2, top: (CAT_H * c - SPARK_SIZE * u) / 2 }}>
          <Frames a={sparks[0]} b={sparks[1]} size={u} seconds={3.2} still={still} />
        </View>
      ) : null}
      {shine ? (
        <Animated.View style={[{ position: 'absolute', left: -CAT_W * c * 0.2, top: -CAT_W * c * 0.28 }, !still && { animationName: glowC, ...easeLoop(4) }]}>
          <Halo size={CAT_W * c * 1.4} />
        </Animated.View>
      ) : null}
      <Bob u={u} depth={mood === 'joy' ? -2 : 1} seconds={CAT_BEAT[mood]} still={still}>
        <Morph id={mood} still={still}>
          {(m) =>
            t.look === 'glass' ? (
              <View style={{ marginTop: -2 * c }}>
                <KorArt mood={m} size={CAT_W * c} />
              </View>
            ) : (
              <KorArt mood={m} size={CAT_W * c} />
            )
          }
        </Morph>
        {still || t.look === 'glass' || character?.art ? null : (
          <Animated.View style={[StyleSheet.absoluteFill, { animationName: blink, ...loop(6.5) }]}>
            <PixelSprite grid={lids} size={c} />
          </Animated.View>
        )}
      </Bob>
    </Animated.View>
  );
}

const PET_BEAT = { joy: 2.8, happy: 3.6, calm: 4.6, worried: 5.6, asleep: 6.4 } as const;


export function PetFloat({ pet, i, u, p, still }: { pet: Pet; i: number; u: number; p: SharedValue<number>; still: boolean }) {
  const t = useTheme();
  const grid = usePetGrid(pet);
  const alert = useMemo(() => alertGrid(t.danger), [t.danger]);
  const float = useAnimatedStyle(() => {
    const surface = 62 - Math.max(0, Math.min(1, p.get())) * 61;
    const top = Math.max(CAT_TOP, Math.min(CAT_BOTTOM, surface - 20));
    return { transform: [{ translateY: (i < 2 ? Math.min(top + 10, 48) : top - 11) * u }] };
  });
  return (
    <Animated.View nativeID={`zk-pet-${i}`} style={[{ position: 'absolute', top: 0, left: petSpot(i, 0).x * u }, float]} pointerEvents="none">
      <Bob u={u} depth={pet.mood === 'joy' ? -1.6 : 1} seconds={PET_BEAT[pet.mood] + i * 0.37} still={still}>
        {t.look === 'glass' ? (
          <Morph id={pet.mood} still={still}>
            {(m) => <SmoothPet kind={pet.kind} mood={m} size={PET_SIZE * u * 1.08} />}
          </Morph>
        ) : (
          <PixelSprite grid={grid} size={u} />
        )}
        {pet.help && pet.mood !== 'asleep' ? (
          <PixelSprite grid={alert} size={u} style={{ position: 'absolute', left: 4.5 * u, top: -6 * u }} />
        ) : null}
      </Bob>
    </Animated.View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    vessel: {
      position: 'absolute',
      overflow: 'hidden',
      isolation: 'isolate', // Safari: canlanan çocuk yuvarlak köşeden taşmasın
      backgroundColor: t.surface2,
    },
    level: { position: 'absolute', left: 0, top: 0 },
  });
