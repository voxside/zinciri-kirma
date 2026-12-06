// Fanusun suyu: yumuşak dalgalanan yüzey çizgisi, su altı kostik ışığı ve yavaşça yükselen kabarcıklar.
// Hepsi su seviyesiyle birlikte hareket eden katmanın içindedir (su çekilince kabarcık havada kalmaz). Yalnızca transform
// ve opacity canlanır; hareket azaltıldıysa durur.

import { memo, useMemo } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

/** Kostik ağı: birbirini kesen yumuşak dalgalı ışık çizgileri (iki genişlikte, kaydırılabilir) */
function causticPath(w: number, h: number, seed: number): string {
  let d = '';
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    const y0 = (h * (r + 0.5)) / rows;
    const amp = h * (0.035 + ((r * 7 + seed) % 5) * 0.008);
    const freq = 2 + ((r + seed) % 3);
    d += `M0 ${y0.toFixed(1)}`;
    for (let x = 8; x <= w; x += 8) d += ` L${x} ${(y0 + amp * Math.sin((x / w) * Math.PI * 2 * freq + r * 1.7 + seed)).toFixed(1)}`;
    d += ' ';
  }
  for (let c = 0; c < 9; c++) {
    const x0 = (w * (c + 0.5)) / 9;
    d += `M${x0.toFixed(1)} 0`;
    for (let y = 8; y <= h; y += 8) d += ` L${(x0 + h * 0.05 * Math.sin((y / h) * Math.PI * 3 + c * 2.1 + seed)).toFixed(1)} ${y}`;
    d += ' ';
  }
  return d;
}

export const Caustics = memo(function Caustics({ d, still }: { d: number; still: boolean }) {
  const paths = useMemo(() => [causticPath(d * 2, d, 1), causticPath(d * 2, d, 4)], [d]);
  const slide = (dx: number, dy: number) => ({ from: { transform: [{ translateX: 0 }, { translateY: 0 }] }, to: { transform: [{ translateX: dx }, { translateY: dy }] } });
  const layer = (i: number) =>
    !still &&
    ({
      animationName: i ? slide(-d, d * 0.06) : slide(-d, -d * 0.04),
      animationDuration: i ? '19s' : '13s',
      animationIterationCount: 'infinite',
      animationTimingFunction: 'linear',
      animationDirection: i ? 'alternate' : 'normal',
    } as const);
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width: d, height: d * 1.2, overflow: 'hidden', mixBlendMode: 'screen' }} pointerEvents="none">
      {paths.map((p, i) => (
        <Animated.View key={i} style={[{ position: 'absolute', left: 0, top: i ? d * 0.08 : 0, opacity: i ? 0.5 : 0.7 }, layer(i)]}>
          <Svg width={d * 2} height={d * 1.1}>
            <Path d={p} stroke="#E8FFFF" strokeOpacity={0.22} strokeWidth={i ? 1.1 : 1.7} fill="none" strokeLinecap="round" />
          </Svg>
        </Animated.View>
      ))}
    </View>
  );
});

/** Kabarcıklar: dipten yüzeye, her biri kendi hızında ve hafif yalpalayarak; yüzeye varınca söner. */
const BUBBLES = [
  [0.22, 0.5, 6.2, 0.1],
  [0.36, 0.32, 7.8, 0.55],
  [0.5, 0.42, 5.4, 0.3],
  [0.63, 0.28, 8.6, 0.8],
  [0.74, 0.55, 6.8, 0.2],
  [0.3, 0.24, 9.4, 0.65],
  [0.82, 0.3, 7.1, 0.45],
  [0.44, 0.62, 10.2, 0.9],
] as const;

export const Bubbles = memo(function Bubbles({ d, top, still }: { d: number; top: number; still: boolean }) {
  if (still) return null;
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width: d, height: d + top }} pointerEvents="none">
      {BUBBLES.map(([x, r, sec, delay], i) => {
        const size = Math.max(2.5, d * 0.028 * (0.6 + r));
        const rise = {
          '0%': { opacity: 0, transform: [{ translateX: 0 }, { translateY: d * 1.05 }] },
          '12%': { opacity: 0.85 },
          '50%': { transform: [{ translateX: size * 1.6 }, { translateY: d * 0.55 }] },
          '88%': { opacity: 0.75 },
          '100%': { opacity: 0, transform: [{ translateX: -size }, { translateY: top + 2 }] },
        };
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: d * x,
              top: 0,
              animationName: rise,
              animationDuration: `${sec}s`,
              animationDelay: `${(-delay * sec).toFixed(2)}s`,
              animationIterationCount: 'infinite',
              animationTimingFunction: 'ease-in',
            } as const}>
            <Svg width={size} height={size}>
              <Circle cx={size / 2} cy={size / 2} r={size / 2 - 0.5} fill="#FFFFFF" fillOpacity={0.18} stroke="#FFFFFF" strokeOpacity={0.75} strokeWidth={0.9} />
              <Circle cx={size * 0.36} cy={size * 0.34} r={size * 0.14} fill="#FFFFFF" fillOpacity={0.9} />
            </Svg>
          </Animated.View>
        );
      })}
    </View>
  );
});
