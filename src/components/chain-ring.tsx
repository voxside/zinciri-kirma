// Günün büyük halkası: metal gövde + erimiş dolum. Rakam ve metin yok.
// Dalga sabit bir çizimdir, yalnızca kaydırılır (transform); seviye yay fiziğiyle yükselir.

import { memo, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

import type { Theme } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useCelebration } from '@/lib/celebrate';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { ChainStatus } from '@/types/models';
import { MetalGradients, type MetalName, metalOf } from './chain-metal';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export const RING_SIZE = 248;
const C = RING_SIZE / 2;
export const RING_OUTER_R = 110; // metal telin orta çizgisi
export const RING_WIRE = 20;
const LIQUID_R = 101; // metal telin iç kenarının hemen altı
const D = LIQUID_R * 2;
const CIRC = 2 * Math.PI * RING_OUTER_R;

export type RingVariant = 'front' | 'back';

function liquidColors(t: Theme, variant: RingVariant, status: ChainStatus): [string, string, string] {
  if (status === 'full') return ['#FFF1BF', t.gold, t.goldDeep];
  if (status === 'saved') return ['#FFFFFF', t.silver, t.silverDeep];
  return variant === 'front' ? ['#FFC58A', t.accent, t.accentDeep] : ['#A5F3E8', t.primary, t.primaryDeep];
}

/** İki dalga boyu genişliğinde, kaydırınca kusursuz tekrar eden yüzey. */
function wave(amp: number): string {
  let d = `M0 ${D + 40} L0 ${12 + amp}`;
  for (let x = 0; x <= D * 2; x += 6) d += ` L${x} ${(12 + amp * Math.cos((x / D) * 2 * Math.PI)).toFixed(2)}`;
  return `${d} L${D * 2} ${D + 40} Z`;
}
const WAVE_FRONT = wave(6);
const WAVE_BACK = wave(8);

const slide = { from: { transform: [{ translateX: 0 }] }, to: { transform: [{ translateX: -D }] } };
const slideBack = { from: { transform: [{ translateX: -D }] }, to: { transform: [{ translateX: 0 }] } };
const spin = { from: { transform: [{ rotate: '0deg' }] }, to: { transform: [{ rotate: '360deg' }] } };
const loop = (seconds: number) =>
  ({ animationDuration: `${seconds}s`, animationIterationCount: 'infinite', animationTimingFunction: 'linear' }) as const;

interface Props {
  progress: number; // 0..1
  status: ChainStatus;
  variant?: RingVariant;
  /** Görünmeyen yüzde sürekli animasyon çalışmasın. */
  active?: boolean;
}

export const ChainRing = memo(function ChainRing({ progress, status, variant = 'front', active = true }: Props) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  const moving = active && !reduced;
  const [c0, c1, c2] = liquidColors(t, variant, status);
  const metal: MetalName = status === 'full' ? 'gold' : status === 'saved' ? 'silver' : 'steel';
  const m = metalOf(t.mode, metal);
  const pre = `ring-${variant}`;

  const p = useSharedValue(progress);
  const pulse = useSharedValue(1);
  const shock = useSharedValue(0);
  const flash = useSharedValue(0);

  useEffect(() => {
    p.set(reduced ? progress : withSpring(progress, { damping: 13, stiffness: 62, mass: 1 }));
  }, [progress, reduced, p]);

  // Kutlama: kullanıcı eylemiyle gelen olayda halka tepki verir.
  const { seq, kind } = useCelebration();
  const last = useRef(seq);
  useEffect(() => {
    if (seq === last.current) return;
    last.current = seq;
    if (!active) return;
    const big = kind === 'day' || kind === 'saved';
    flash.set(withSequence(withTiming(big ? 1 : 0.5, { duration: 160 }), withTiming(0, { duration: big ? 1100 : 500 })));
    if (reduced) return;
    pulse.set(
      withSequence(
        withTiming(big ? 0.93 : 0.97, { duration: 110 }),
        withSpring(big ? 1.07 : 1.025, { damping: 7, stiffness: 190 }),
        withSpring(1, { damping: 11, stiffness: 130 }),
      ),
    );
    if (big) {
      shock.set(0);
      shock.set(withDelay(110, withTiming(1, { duration: 850, easing: Easing.out(Easing.cubic) })));
    }
  }, [seq, kind, active, reduced, pulse, shock, flash]);

  const levelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - Math.min(1.04, Math.max(0, p.get()))) * (D + 22) - 18 }],
  }));
  const arcProps = useAnimatedProps(() => {
    const v = Math.min(1, Math.max(0, p.get()));
    return { strokeDashoffset: CIRC * (1 - v), strokeOpacity: v < 0.004 ? 0 : 1 };
  });
  const bodyStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() }] }));
  // Parlaklık ilerlemeyle artar, kutlamada parlar.
  const glowStyle = useAnimatedStyle(() => ({
    opacity: Math.min(0.95, 0.1 + 0.4 * Math.min(1, Math.max(0, p.get())) + 0.5 * flash.get()),
  }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: 0.55 * flash.get() }));
  const shockStyle = useAnimatedStyle(() => {
    const s = shock.get();
    return { opacity: s > 0 && s < 1 ? 0.8 * (1 - s) : 0, transform: [{ scale: 0.9 + s * 0.7 }] };
  });

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={variant === 'front' ? 'Günün halkası' : 'Güne özel görevler halkası'}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}>
      <Animated.View style={[styles.glow, glowStyle]}>
        <Svg width={RING_SIZE * 1.5} height={RING_SIZE * 1.5}>
          <Defs>
            <RadialGradient id={`${pre}-glow`} cx="50%" cy="50%" r="50%">
              <Stop offset="0.5" stopColor={c1} stopOpacity={0.75} />
              <Stop offset="0.72" stopColor={c1} stopOpacity={0.28} />
              <Stop offset="1" stopColor={c1} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={RING_SIZE * 0.75} cy={RING_SIZE * 0.75} r={RING_SIZE * 0.75} fill={`url(#${pre}-glow)`} />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.shock, { borderColor: c1 }, shockStyle]} />

      <Animated.View style={[styles.body, bodyStyle]}>
        {/* Hazne ve sıvı */}
        <View style={styles.vessel}>
          <Animated.View style={[styles.level, levelStyle]}>
            <Animated.View style={[styles.waveRow, { opacity: 0.45 }, moving && { animationName: slideBack, ...loop(5.2) }]}>
              <Svg width={D * 2} height={D + 40}>
                <Path d={WAVE_BACK} fill={c2} />
              </Svg>
            </Animated.View>
            <Animated.View style={[styles.waveRow, moving && { animationName: slide, ...loop(3.6) }]}>
              <Svg width={D * 2} height={D + 40}>
                <Defs>
                  <LinearGradient id={`${pre}-liquid`} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={c0} />
                    <Stop offset="0.12" stopColor={c1} />
                    <Stop offset="1" stopColor={c2} />
                  </LinearGradient>
                </Defs>
                <Path d={WAVE_FRONT} fill={`url(#${pre}-liquid)`} />
              </Svg>
            </Animated.View>
          </Animated.View>
          {/* Cam kubbe: iç gölge ve yansıma */}
          <Svg width={D} height={D} style={StyleSheet.absoluteFill}>
            <Defs>
              <RadialGradient id={`${pre}-dome`} cx="50%" cy="46%" r="54%">
                <Stop offset="0.62" stopColor="#000" stopOpacity={0} />
                <Stop offset="1" stopColor="#000" stopOpacity={t.mode === 'night' ? 0.5 : 0.2} />
              </RadialGradient>
              <LinearGradient id={`${pre}-shine`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#fff" stopOpacity={t.mode === 'night' ? 0.28 : 0.6} />
                <Stop offset="1" stopColor="#fff" stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Circle cx={LIQUID_R} cy={LIQUID_R} r={LIQUID_R} fill={`url(#${pre}-dome)`} />
            <Path d={`M ${D * 0.2} ${D * 0.36} A ${D * 0.36} ${D * 0.36} 0 0 1 ${D * 0.74} ${D * 0.2} A ${D * 0.5} ${D * 0.42} 0 0 0 ${D * 0.2} ${D * 0.36} Z`} fill={`url(#${pre}-shine)`} />
          </Svg>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c0 }, flashStyle]} />
        </View>

        {/* Metal gövde */}
        <Svg width={RING_SIZE} height={RING_SIZE} style={StyleSheet.absoluteFill}>
          <Defs>
            <MetalGradients mode={t.mode} prefix={pre} />
            <LinearGradient id={`${pre}-arc`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={c0} />
              <Stop offset="0.5" stopColor={c1} />
              <Stop offset="1" stopColor={c2} />
            </LinearGradient>
          </Defs>
          <Circle cx={C + 1.5} cy={C + 4} r={RING_OUTER_R} fill="none" stroke="#000" strokeOpacity={t.mode === 'night' ? 0.4 : 0.14} strokeWidth={RING_WIRE + 2} />
          <Circle cx={C} cy={C} r={RING_OUTER_R} fill="none" stroke={m.edge} strokeWidth={RING_WIRE} />
          <Circle cx={C} cy={C} r={RING_OUTER_R} fill="none" stroke={`url(#${pre}-${metal})`} strokeWidth={RING_WIRE - 3} />
          {/* Oyuk kanal: ilerleme burada akar */}
          <Circle cx={C} cy={C} r={RING_OUTER_R} fill="none" stroke={m.edge} strokeOpacity={0.75} strokeWidth={7} />
          <G transform={`rotate(-90 ${C} ${C})`}>
            <AnimatedCircle
              cx={C}
              cy={C}
              r={RING_OUTER_R}
              fill="none"
              stroke={`url(#${pre}-arc)`}
              strokeWidth={6}
              strokeLinecap="round"
              strokeDasharray={`${CIRC} ${CIRC}`}
              animatedProps={arcProps}
            />
          </G>
          <Circle cx={C - 1.6} cy={C - 1.6} r={RING_OUTER_R + RING_WIRE / 2 - 3.4} fill="none" stroke="#fff" strokeOpacity={0.4} strokeWidth={1.6} />
          <Circle cx={C + 1} cy={C + 1} r={RING_OUTER_R - RING_WIRE / 2 + 3} fill="none" stroke="#fff" strokeOpacity={0.18} strokeWidth={1.2} />
        </Svg>

        {/* Metalin üzerinde gezen ışık */}
        {moving ? (
          <Animated.View style={[StyleSheet.absoluteFill, { animationName: spin, ...loop(7) }]}>
            <Svg width={RING_SIZE} height={RING_SIZE}>
              <G fill="none" stroke="#fff" strokeLinecap="round">
                <Path d={arcPath(RING_OUTER_R, -118, -62)} strokeOpacity={0.14} strokeWidth={RING_WIRE - 5} />
                <Path d={arcPath(RING_OUTER_R + 6, -108, -72)} strokeOpacity={0.5} strokeWidth={2.4} />
              </G>
            </Svg>
          </Animated.View>
        ) : null}
      </Animated.View>
    </View>
  );
});

function arcPath(r: number, from: number, to: number): string {
  const pt = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(C + r * Math.cos(a)).toFixed(1)} ${(C + r * Math.sin(a)).toFixed(1)}`;
  };
  return `M ${pt(from)} A ${r} ${r} 0 0 1 ${pt(to)}`;
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrap: { width: RING_SIZE, height: RING_SIZE },
    glow: { position: 'absolute', left: -RING_SIZE * 0.25, top: -RING_SIZE * 0.25 },
    shock: {
      position: 'absolute',
      left: C - RING_OUTER_R,
      top: C - RING_OUTER_R,
      width: RING_OUTER_R * 2,
      height: RING_OUTER_R * 2,
      borderRadius: RING_OUTER_R,
      borderWidth: 5,
    },
    body: { width: RING_SIZE, height: RING_SIZE },
    vessel: {
      position: 'absolute',
      left: C - LIQUID_R,
      top: C - LIQUID_R,
      width: D,
      height: D,
      borderRadius: LIQUID_R,
      overflow: 'hidden',
      isolation: 'isolate', // Safari: canlanan çocuk yuvarlak köşeden taşmasın
      backgroundColor: t.surface,
    },
    level: { position: 'absolute', left: 0, right: 0, top: 0, height: D + 40 },
    waveRow: { position: 'absolute', left: 0, top: 0, width: D * 2, height: D + 40 },
  });
