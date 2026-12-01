// Yay fizikli ilerleme çubuğu. Dolarken üzerinden ışık geçer; yalnızca transform/opacity canlanır.

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import type { Theme } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useStyles, useTheme } from '@/theme/theme-context';

interface Props {
  /** 0..1 */
  value: number;
  color: string;
  label: string;
  height?: number;
}

/** Piksel görünümde çubuk on bölmelidir. */
const TICKS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export function ProgressBar({ value, color, label, height = 10 }: Props) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const v = Math.max(0, Math.min(1, value));
  const p = useSharedValue(v);
  const shine = useSharedValue(0);
  const prev = useRef(v);

  useEffect(() => {
    const grew = v > prev.current;
    prev.current = v;
    if (reduced) {
      p.set(v);
      return;
    }
    p.set(withSpring(v, { damping: 14, stiffness: 110, mass: 0.9 }));
    if (grew) {
      shine.set(0);
      shine.set(
        v >= 1
          ? withSequence(
              withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) }),
              withTiming(0, { duration: 0 }),
              withDelay(80, withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) })),
            )
          : withTiming(1, { duration: 800, easing: Easing.out(Easing.quad) }),
      );
    }
  }, [v, reduced, p, shine]);

  const fill = useAnimatedStyle(() => ({
    transform: [{ translateX: (Math.min(1.02, Math.max(0, p.get())) - 1) * width }],
  }));
  const sweep = useAnimatedStyle(() => {
    const s = shine.get();
    return { opacity: s > 0 && s < 1 ? 0.75 : 0, transform: [{ translateX: s * (width + 60) - 60 }, { skewX: '-20deg' }] };
  });

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      style={[styles.track, { height, borderRadius: t.round(height / 2) }]}>
      {width > 0 ? (
        <Animated.View style={[styles.fill, { borderRadius: t.round(height / 2), backgroundColor: color }, fill]}>
          <View style={[styles.gloss, { height: Math.max(2, height * 0.28), borderRadius: t.round(height / 2) }]} />
          <Animated.View style={[styles.sweep, sweep]} />
        </Animated.View>
      ) : null}
      {t.look === 'pixel' ? TICKS.map((i) => <View key={i} style={[styles.tick, { left: `${i * 10}%` }]} />) : null}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    track: { overflow: 'hidden', backgroundColor: t.surface2 },
    fill: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
    gloss: { position: 'absolute', left: 6, right: 6, top: 2, backgroundColor: 'rgba(255,255,255,0.35)' },
    tick: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: t.bg, opacity: 0.55 },
    sweep: { position: 'absolute', top: 0, bottom: 0, width: 40, backgroundColor: 'rgba(255,255,255,0.8)' },
  });
