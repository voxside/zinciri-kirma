// Piksel ızgarasını ekrana çizer. Piksel boyu cihaz piksellerine yuvarlanır ki kenarlar keskin kalsın.

import { memo, useMemo } from 'react';
import { PixelRatio, type StyleProp, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Grid } from './grid';

/** İstenen piksel boyunu cihazın tam pikseline oturtur. */
export const snap = (size: number) => Math.max(1, Math.round(size * PixelRatio.get())) / PixelRatio.get();

export const PixelSprite = memo(function PixelSprite({ grid, size, style }: { grid: Grid; size: number; style?: StyleProp<ViewStyle> }) {
  const paths = useMemo(() => grid.paths(), [grid]);
  return (
    <View style={[{ width: grid.w * size, height: grid.h * size }, style]} pointerEvents="none">
      <Svg width={grid.w * size} height={grid.h * size} viewBox={`0 0 ${grid.w} ${grid.h}`}>
        {paths.map((p) => (
          <Path key={p.color} d={p.d} fill={p.color} />
        ))}
      </Svg>
    </View>
  );
});
