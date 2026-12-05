// Yüz ifadesi gibi durumlar değişince eski hal söner, yenisi aynı anda belirir: ani kesme ve boş kare olmaz. Eski hal
// sönmeden kalsaydı saydam çizimlerde (su canlıları) iki yüz bir an üst üste görünürdü.

import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

const MS = 420;
const fadeIn = { from: { opacity: 0 }, to: { opacity: 1 } } as const;
const fadeOut = { from: { opacity: 1 }, to: { opacity: 0 } } as const;
const ease = { animationDuration: `${MS}ms`, animationTimingFunction: 'ease-in-out', animationFillMode: 'both' } as const;

export function Morph<T extends string>({ id, still, children }: { id: T; still: boolean; children: (id: T) => ReactNode }) {
  const [state, setState] = useState<{ now: T; old: T | null }>({ now: id, old: null });
  if (state.now !== id) setState({ now: id, old: state.now });
  useEffect(() => {
    if (state.old === null) return;
    const off = setTimeout(() => setState((s) => ({ ...s, old: null })), MS + 40);
    return () => clearTimeout(off);
  }, [state]);

  return (
    <View>
      {state.old !== null && !still ? (
        <Animated.View key={`old-${state.old}`} style={[StyleSheet.absoluteFill, { animationName: fadeOut, ...ease }]}>
          {children(state.old)}
        </Animated.View>
      ) : null}
      <Animated.View
        key={state.now}
        style={state.old !== null && !still ? { animationName: fadeIn, ...ease } : null}>
        {children(state.now)}
      </Animated.View>
    </View>
  );
}
