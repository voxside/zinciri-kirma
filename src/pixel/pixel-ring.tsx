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
import { SmoothCat, SmoothPet } from '@/glass/creatures';
import { PixelSprite, snap } from './pixel-sprite';
import { usePetGrid } from './use-pet-grid';
import { alertGrid, CAT_H, CAT_W, catBlinkGrid, catGrid, PET_SIZE, SPARK_SIZE, sparkGrid } from './sprites';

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

const bob = {
  '0%': { transform: [{ translateY: 0 }] },
  '49%': { transform: [{ translateY: 0 }] },
  '50%': { transform: [{ translateY: 1 }] },
  '100%': { transform: [{ translateY: 1 }] },
} as const;
const frameA = { '0%': { opacity: 1 }, '49%': { opacity: 1 }, '50%': { opacity: 0 }, '100%': { opacity: 0 } } as const;
const frameB = { '0%': { opacity: 0 }, '49%': { opacity: 0 }, '50%': { opacity: 1 }, '100%': { opacity: 1 } } as const;
const blink = { '0%': { opacity: 0 }, '95%': { opacity: 0 }, '96%': { opacity: 1 }, '99%': { opacity: 1 }, '100%': { opacity: 0 } } as const;
const loop = (s: number) => ({ animationDuration: `${s}s`, animationIterationCount: 'infinite', animationTimingFunction: 'linear' }) as const;

/** İki kareyi sırayla gösterir; hareket kapalıysa ilk kare durur. */
export function Frames({ a, b, size, seconds, still }: { a: Grid; b: Grid; size: number; seconds: number; still: boolean }) {
  return (
    <>
      <Animated.View style={!still && { animationName: frameA, ...loop(seconds) }}>
        <PixelSprite grid={a} size={size} />
      </Animated.View>
      {still ? null : (
        <Animated.View style={[StyleSheet.absoluteFill, { animationName: frameB, ...loop(seconds) }]}>
          <PixelSprite grid={b} size={size} />
        </Animated.View>
      )}
    </>
  );
}

function Bob({ u, seconds, depth = 1, still, children }: { u: number; seconds: number; depth?: number; still: boolean; children: ReactNode }) {
  const name = useMemo(
    () => ({ ...bob, '50%': { transform: [{ translateY: u * depth }] }, '100%': { transform: [{ translateY: u * depth }] } }),
    [u, depth],
  );
  return <Animated.View style={!still && { animationName: name, ...loop(seconds) }}>{children}</Animated.View>;
}

function liquid(t: Theme, variant: 'front' | 'back', status: ChainStatus): [string, string, string] {
  if (variant === 'back') return ['#A5F3E8', t.primary, t.primaryDeep];
  if (status === 'saved') return ['#FFFFFF', t.silver, t.silverDeep];
  return ['#FFC58A', t.accent, t.accentDeep];
}

const CAT_BEAT: Record<CatMood, number> = { sad: 3.2, calm: 1.6, happy: 0.9, joy: 0.42 };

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
    pulse.set(withSequence(withTiming(big ? 0.94 : 0.98, { duration: 100 }), withSpring(1, { damping: 8, stiffness: 180 })));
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
          <Animated.View style={!still && { animationName: slide, ...loop(2.6) }}>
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
  const cat = useMemo(() => catGrid(mood), [mood]);
  const lids = useMemo(() => catBlinkGrid(mood), [mood]);
  const sparks = useMemo(() => {
    const colors = [t.mode === 'night' ? '#FFD36B' : '#FFF1BF', '#2DD4BF', '#FFFFFF'];
    return [sparkGrid(0, colors), sparkGrid(1, colors)] as const;
  }, [t.mode]);
  const float = useAnimatedStyle(() => {
    const surface = 62 - Math.max(0, Math.min(1, p.get())) * 61;
    return { transform: [{ translateY: Math.max(CAT_TOP, Math.min(CAT_BOTTOM, surface - 20)) * u }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', top: 0, left: (C + 0.5) * u - (CAT_W / 2) * c, width: CAT_W * c, height: CAT_H * c }, float]} pointerEvents="none">
      {mood === 'joy' && t.look !== 'glass' ? (
        <View style={{ position: 'absolute', left: (CAT_W * c - SPARK_SIZE * u) / 2, top: (CAT_H * c - SPARK_SIZE * u) / 2 }}>
          <Frames a={sparks[0]} b={sparks[1]} size={u} seconds={0.7} still={still} />
        </View>
      ) : null}
      <Bob u={u} depth={mood === 'joy' ? -3 : 1} seconds={CAT_BEAT[mood]} still={still}>
        {t.look === 'glass' ? (
          <View style={{ marginTop: -2 * c }}>
            <SmoothCat mood={mood} size={CAT_W * c} />
          </View>
        ) : (
          <PixelSprite grid={cat} size={c} />
        )}
        {still || t.look === 'glass' ? null : (
          <Animated.View style={[StyleSheet.absoluteFill, { animationName: blink, ...loop(4.2) }]}>
            <PixelSprite grid={lids} size={c} />
          </Animated.View>
        )}
      </Bob>
    </Animated.View>
  );
}

const PET_BEAT = { joy: 0.5, happy: 1, calm: 1.9, worried: 3.4, asleep: 4.6 } as const;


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
    <Animated.View style={[{ position: 'absolute', top: 0, left: petSpot(i, 0).x * u }, float]} pointerEvents="none">
      <Bob u={u} depth={pet.mood === 'joy' ? -2 : 1} seconds={PET_BEAT[pet.mood] + i * 0.13} still={still}>
        {t.look === 'glass' ? <SmoothPet kind={pet.kind} mood={pet.mood} size={PET_SIZE * u * 1.08} /> : <PixelSprite grid={grid} size={u} />}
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
