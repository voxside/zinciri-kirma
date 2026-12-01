// Yoldaş: halkanın sol üstünde süzülür. Dokununca market açılır.

import { Pressable } from 'react-native';
import Animated from 'react-native-reanimated';

import { CompanionArt } from '@/glass/wardrobe';
import { useLoadout } from '@/hooks/use-market';
import { haptic } from '@/lib/haptics';
import type { CatMood } from '@/shared/game';

const drift = {
  '0%': { transform: [{ translateY: 0 }, { rotate: '-3deg' }] },
  '50%': { transform: [{ translateY: -5 }, { rotate: '3deg' }] },
  '100%': { transform: [{ translateY: 0 }, { rotate: '-3deg' }] },
} as const;

export function CompanionSpot({ left, top, size, mood, still, onPress }: { left: number; top: number; size: number; mood: CatMood; still: boolean; onPress: () => void }) {
  const { companion } = useLoadout();
  if (!companion) return null;
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      nativeID="zk-companion"
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={`Yoldaşın ${companion.name}: marketi aç`}
      style={{ position: 'absolute', left, top, width: size, height: size, zIndex: 1 }}>
      <Animated.View style={!still && { animationName: drift, animationDuration: '4.6s', animationIterationCount: 'infinite', animationTimingFunction: 'ease-in-out' }}>
        <CompanionArt item={companion} size={size} mood={mood} />
      </Animated.View>
    </Pressable>
  );
}
