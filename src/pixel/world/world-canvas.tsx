// iOS/Android: tuval yok; saatin gökyüzü renkleri düz bantlarla gösterilir. Asıl dünya web'dedir: world-canvas.web.tsx

import { StyleSheet, View } from 'react-native';

import { type RGB, skyAt } from '@/shared/sky';
import type { WorldProps } from './world-props';

const css = (c: RGB) => `rgb(${c.map(Math.round).join(',')})`;

export function WorldCanvas({ minute }: WorldProps) {
  const sky = skyAt(minute);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={{ flex: 2, backgroundColor: css(sky.top) }} />
      <View style={{ flex: 2, backgroundColor: css(sky.mid) }} />
      <View style={{ flex: 1, backgroundColor: css(sky.low) }} />
      <View style={{ flex: 6, backgroundColor: css([83 * sky.light[0], 148 * sky.light[1], 68 * sky.light[2]]) }} />
    </View>
  );
}
