// Seri alevi: katmanlı alev dilleri + yükselen kıvılcımlar.
// Yalnızca transform/opacity canlanır (web'de gerçek CSS animasyonu → ekran kartı); seri büyüdükçe güçlenir.

import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import type { ThemeMode } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

interface Level {
  /** Alev yüksekliği (tabana göre) */
  height: number;
  tongues: number;
  sparks: number;
  /** dış, orta, iç */
  colors: [string, string, string];
  glow: string;
}

/** Seri gününe göre kademe. 0: alev yok. */
export function fireLevel(streak: number): number {
  if (streak <= 0) return 0;
  if (streak < 3) return 1;
  if (streak < 7) return 2;
  if (streak < 14) return 3;
  if (streak < 30) return 4;
  return 5;
}

export const FIRE_LEVELS: Level[] = [
  { height: 0, tongues: 0, sparks: 0, colors: ['', '', ''], glow: '' },
  { height: 0.5, tongues: 3, sparks: 3, colors: ['#E8501C', '#FF8A2B', '#FFD27A'], glow: '#FF7A1A' },
  { height: 0.62, tongues: 4, sparks: 5, colors: ['#E8451A', '#FF8420', '#FFDE8A'], glow: '#FF7A1A' },
  { height: 0.76, tongues: 5, sparks: 7, colors: ['#E33A12', '#FF7D14', '#FFE79E'], glow: '#FF6A10' },
  { height: 0.9, tongues: 5, sparks: 9, colors: ['#D92B12', '#FF7410', '#FFF0B8'], glow: '#FF5A0A' },
  // 30+ gün: içi maviye dönen en sıcak alev
  { height: 1, tongues: 6, sparks: 11, colors: ['#C81E4A', '#FF6A1A', '#BDEBFF'], glow: '#FF4D2E' },
];

const TONGUE = 'M50 0 C58 26 88 44 88 78 C88 104 71 120 50 120 C29 120 12 104 12 78 C12 58 26 50 34 32 C38 44 42 48 46 44 C52 36 48 16 50 0 Z';

/** 0..1 arası sabit sözde rastgele: her çizimde aynı yerleşim. */
const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

const flicker = {
  '0%': { transform: [{ scaleY: 0.92 }, { scaleX: 1.02 }, { skewX: '-3deg' }] },
  '25%': { transform: [{ scaleY: 1.06 }, { scaleX: 0.95 }, { skewX: '2deg' }] },
  '50%': { transform: [{ scaleY: 0.97 }, { scaleX: 1.04 }, { skewX: '4deg' }] },
  '75%': { transform: [{ scaleY: 1.1 }, { scaleX: 0.93 }, { skewX: '-2deg' }] },
  '100%': { transform: [{ scaleY: 0.92 }, { scaleX: 1.02 }, { skewX: '-3deg' }] },
} as const;

const breathe = {
  '0%': { opacity: 0.55, transform: [{ scale: 0.96 }] },
  '50%': { opacity: 0.85, transform: [{ scale: 1.04 }] },
  '100%': { opacity: 0.55, transform: [{ scale: 0.96 }] },
} as const;

interface Props {
  streak: number;
  width: number;
  /** En güçlü kademedeki yükseklik */
  maxHeight: number;
  mode: ThemeMode;
}

export const StreakFire = memo(function StreakFire({ streak, width, maxHeight, mode }: Props) {
  const reduced = useReducedMotion();
  const lv = FIRE_LEVELS[fireLevel(streak)];
  if (!lv.tongues) return null;
  const h = maxHeight * lv.height;
  const id = `fire-${fireLevel(streak)}`;

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, { width, height: h, opacity: mode === 'night' ? 0.95 : 0.85 }]}>
      <Animated.View
        style={[
          styles.glow,
          { width: width * 1.25, height: h * 1.2, left: -width * 0.125 },
          reduced
            ? { opacity: 0.6 }
            : { animationName: breathe, animationDuration: '2.6s', animationIterationCount: 'infinite', animationTimingFunction: 'ease-in-out' },
        ]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={`${id}-glow`} cx="50%" cy="75%" rx="50%" ry="62%">
              <Stop offset="0" stopColor={lv.glow} stopOpacity={mode === 'night' ? 0.55 : 0.4} />
              <Stop offset="1" stopColor={lv.glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Path d="M0 0H100V100H0Z" fill={`url(#${id}-glow)`} />
        </Svg>
      </Animated.View>

      {Array.from({ length: lv.tongues }, (_, i) => {
        // Ortadakiler uzun, kenardakiler kısa
        const pos = lv.tongues === 1 ? 0.5 : i / (lv.tongues - 1);
        const center = 1 - Math.abs(pos - 0.5) * 2;
        const th = h * (0.48 + 0.52 * center) * (0.9 + rnd(i) * 0.15);
        const tw = width * (0.34 + 0.14 * center);
        return (
          <Animated.View
            key={i}
            style={[
              styles.tongue,
              { left: pos * (width - tw), width: tw, height: th, transformOrigin: 'bottom' },
              !reduced && {
                animationName: flicker,
                animationDuration: `${(1.05 + rnd(i + 5) * 0.7).toFixed(2)}s`,
                animationDelay: `${(-rnd(i + 9) * 1.5).toFixed(2)}s`,
                animationIterationCount: 'infinite',
                animationTimingFunction: 'ease-in-out',
              },
            ]}>
            <Svg width="100%" height="100%" viewBox="0 0 100 120" preserveAspectRatio="none">
              <Defs>
                <RadialGradient id={`${id}-${i}`} cx="50%" cy="74%" rx="54%" ry="74%">
                  <Stop offset="0" stopColor={lv.colors[2]} stopOpacity={0.95} />
                  <Stop offset="0.42" stopColor={lv.colors[1]} stopOpacity={0.9} />
                  <Stop offset="0.86" stopColor={lv.colors[0]} stopOpacity={0.72} />
                  <Stop offset="1" stopColor={lv.colors[0]} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Path d={TONGUE} fill={`url(#${id}-${i})`} />
            </Svg>
          </Animated.View>
        );
      })}

      {reduced ? null : <Sparks n={lv.sparks} width={width} h={h} color={lv.colors[2]} />}
    </View>
  );
});

function Sparks({ n, width, h, color }: { n: number; width: number; h: number; color: string }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const size = 2 + rnd(i + 21) * 2.5;
        const drift = (rnd(i + 31) - 0.5) * 46;
        return (
          <Animated.View
            key={i}
            style={[
              styles.spark,
              { left: width * (0.15 + rnd(i + 3) * 0.7), bottom: h * 0.25, width: size, height: size, borderRadius: size, backgroundColor: color },
              {
                animationName: {
                  '0%': { opacity: 0, transform: [{ translateY: 0 }, { translateX: 0 }, { scale: 1 }] },
                  '15%': { opacity: 1, transform: [{ translateY: -h * 0.15 }, { translateX: drift * 0.15 }, { scale: 1 }] },
                  '100%': { opacity: 0, transform: [{ translateY: -h * (0.8 + rnd(i + 41) * 0.5) }, { translateX: drift }, { scale: 0.3 }] },
                },
                animationDuration: `${(1.6 + rnd(i + 51) * 1.6).toFixed(2)}s`,
                animationDelay: `${(-rnd(i + 61) * 3).toFixed(2)}s`,
                animationIterationCount: 'infinite',
                animationTimingFunction: 'ease-out',
              },
            ]}
          />
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', bottom: 0, left: 0 },
  glow: { position: 'absolute', bottom: 0 },
  tongue: { position: 'absolute', bottom: 0 },
  spark: { position: 'absolute' },
});
