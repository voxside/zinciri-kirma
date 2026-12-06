// Kutlama parçacıkları (iOS/Android). Web sürümü: celebration.web.tsx

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { FxBurst, fxFor } from '@/glass/fx-burst';
import { useLoadout } from '@/hooks/use-market';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useCelebration } from '@/lib/celebrate';
import { useTheme } from '@/theme/theme-context';

const COUNT = { task: 10, goal: 22, saved: 26, day: 36 };

export function Celebration() {
  const t = useTheme();
  const reduced = useReducedMotion();
  const { seq, kind } = useCelebration();
  const { width, height } = useWindowDimensions();
  const loadout = useLoadout();
  const [shown, setShown] = useState(0);
  const progress = useSharedValue(0);
  const first = useRef(seq);

  useEffect(() => {
    if (seq === first.current || reduced) return;
    const ms = kind === 'task' ? 700 : 1900;
    progress.set(0);
    progress.set(withTiming(1, { duration: ms, easing: Easing.out(Easing.quad) }));
    const on = setTimeout(() => setShown(seq), 0);
    const off = setTimeout(() => setShown(0), ms + 60);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
    };
  }, [seq, kind, reduced, progress]);

  if (!shown) return null;
  const fx = fxFor(loadout, kind);
  const colors = kind === 'saved' ? [t.silver, t.silverDeep, t.primary] : [t.accent, t.gold, t.primary, t.cat.call];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: COUNT[kind] }, (_, i) => (
        <Bit key={i} i={i} n={COUNT[kind]} p={progress} x={width / 2} y={height * 0.6} small={kind === 'task'} color={colors[i % colors.length]} />
      ))}
      {fx.length ? <FxBurst key={shown} fx={fx} x={width / 2} y={height * 0.6} big={kind !== 'task'} /> : null}
    </View>
  );
}

function Bit({ i, n, p, x, y, small, color }: { i: number; n: number; p: SharedValue<number>; x: number; y: number; small: boolean; color: string }) {
  const a = small ? (i / n) * Math.PI * 2 : -Math.PI / 2 + ((i / (n - 1)) * 2 - 1) * 1.15;
  const reach = (small ? 70 : 300) * (0.55 + ((i * 37) % 45) / 100);
  const size = small ? 5 : 8 + (i % 3) * 2;
  const style = useAnimatedStyle(() => {
    const v = p.get();
    return {
      opacity: v < 0.7 ? 1 : (1 - v) / 0.3,
      transform: [
        { translateX: x + Math.cos(a) * reach * v },
        { translateY: y + Math.sin(a) * reach * v + (small ? 30 : 260) * v * v },
        { rotate: `${v * 540 + i * 40}deg` },
      ],
    };
  });
  return <Animated.View style={[styles.bit, { width: size, height: size, backgroundColor: color, borderRadius: i % 3 ? 2 : size / 2 }, style]} />;
}

const styles = StyleSheet.create({ bit: { position: 'absolute', left: 0, top: 0 } });
