// Piksel hazne: metal halka + sıvı + (ön yüzde) su dünyası: ana karakter ve ilgi alanı canlıları (src/components/aquarium.tsx).
// Yalnızca transform/opacity canlanır.

import { memo, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { type Aquarium, AquaStage } from '@/components/aquarium';
import { type MetalName, metalOf } from '@/components/chain-metal';
import type { Theme } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useCelebration } from '@/lib/celebrate';
import type { CatMood } from '@/shared/game';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { ChainStatus } from '@/types/models';
import { Grid } from './grid';
import { PixelSprite } from './pixel-sprite';

/** Halka ızgarası (sanat pikseli) */
export const RING_PX = 83;
export const RING_WIRE_PX = 7;
const C = 41;
const WAVE_W = 24;
/** Haznenin iç yarıçapı (halka ızgarası birimi): 73 birimlik iç daire */
export const VESSEL_R = 36.5;

// Yumuşak salınım: basamak ve ani açma-kapama yok.
const glow = (lo: number, hi: number) => ({ '0%': { opacity: lo }, '50%': { opacity: hi }, '100%': { opacity: lo } });
const glowA = glow(0.15, 0.95);
const glowB = glow(0.95, 0.15);
const sway = {
  '0%': { transform: [{ scaleY: 0.985 }, { skewX: '-0.9deg' }] },
  '50%': { transform: [{ scaleY: 1.03 }, { skewX: '0.9deg' }] },
  '100%': { transform: [{ scaleY: 0.985 }, { skewX: '-0.9deg' }] },
} as const;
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

/** Ön yüzde su (yüzeyde açık turkuaz, dipte koyu mavi), kurtarılan gün gümüş; arka yüzde ilerleme sıvısı. */
function liquid(t: Theme, variant: 'front' | 'back', status: ChainStatus): [string, string, string] {
  if (variant === 'back') return ['#A5F3E8', t.primary, t.primaryDeep];
  if (status === 'saved') return ['#FFFFFF', '#CFE2EE', '#8FB0C4'];
  return ['#B9F6F4', '#2FB6D3', '#0F5C93'];
}

interface Props {
  u: number;
  progress: number;
  status: ChainStatus;
  variant: 'front' | 'back';
  active: boolean;
  /** Ön yüz: su dünyası (su seviyesi ve canlılar) */
  aqua?: Aquarium;
}

export const PixelRing = memo(function PixelRing({ u, progress, status, variant, active, aqua }: Props) {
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

  // Ön yüzde su seviyesi su dünyasından gelir (dalga tepesi 1 birim aşağıda); arka yüzde ilerleme.
  const world = aqua?.world;
  const level = useAnimatedStyle(() =>
    world
      ? { transform: [{ translateY: (73 * (1 - world.get().level) - 1) * u }] }
      : { transform: [{ translateY: (62 - Math.max(0, Math.min(1, p.get())) * 61 - 6) * u }] },
  );
  const body = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() }] }));
  const slide = useMemo(() => ({ from: { transform: [{ translateX: 0 }] }, to: { transform: [{ translateX: -WAVE_W * u }] } }), [u]);

  return (
    <Animated.View
      style={[{ width: RING_PX * u, height: RING_PX * u }, body]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={variant === 'front' ? `Günün halkası${aqua?.creatures.length ? `, su perisi ${MOOD_TEXT[aqua.mood]}` : ''}` : 'Güne özel görevler halkası'}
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

      {variant === 'front' && aqua ? (
        <View style={styles.stage} pointerEvents="none">
          <AquaStage aqua={aqua} still={still} />
        </View>
      ) : null}

      <PixelSprite grid={ring} size={u} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
});

const MOOD_TEXT: Record<CatMood, string> = { sad: 'üzgün', calm: 'sakin', happy: 'mutlu', joy: 'çok sevinçli' };

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    vessel: {
      position: 'absolute',
      overflow: 'hidden',
      isolation: 'isolate', // Safari: canlanan çocuk yuvarlak köşeden taşmasın
      backgroundColor: t.surface2,
    },
    level: { position: 'absolute', left: 0, top: 0 },
    // Canlıların önden/arkadan geçiş sırası kendi katmanında kalır; metal halka hep üstte
    stage: { ...StyleSheet.absoluteFill, zIndex: 0, isolation: 'isolate' },
  });
