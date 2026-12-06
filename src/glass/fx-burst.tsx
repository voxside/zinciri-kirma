// Takılı kutlama efektleri (market): görev bitince ya da efekt markette takılınca dokunulan yerde bir kez patlar.
// Konfeti sprite'ı, sıcak güneş parıltısı (ekran karışımlı ışık) ve büyük kutlamalarda aurora halkası. Yalnızca
// transform ve opacity canlanır; hareket azaltıldıysa hiç çizilmez (çağıran karar verir).

import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import type { CelebrationKind } from '@/lib/celebrate';
import type { MarketItem, Slot } from '@/shared/market';
import { fit, Sprite } from './sea-art';

export type FxKind = 'confetti' | 'glow' | 'aurora';

/** Takılı ürünlerden bu kutlamada oynayacak efektler */
export function fxFor(loadout: Partial<Record<Slot, MarketItem>>, kind: CelebrationKind): FxKind[] {
  const big = kind !== 'task';
  const out: FxKind[] = [];
  if (loadout.glow) out.push('glow');
  if (loadout.frame?.id === 'aurora' && big) out.push('aurora');
  if (loadout.confetti) out.push('confetti');
  return out;
}

const POP = {
  '0%': { opacity: 0, transform: [{ scale: 0.35 }] },
  '22%': { opacity: 1, transform: [{ scale: 1.08 }] },
  '70%': { opacity: 0.9, transform: [{ scale: 1 }] },
  '100%': { opacity: 0, transform: [{ scale: 1.18 }] },
} as const;

/** Tek patlama; `key` ile her kutlamada yeniden kurulur. */
export function FxBurst({ fx, x, y, big }: { fx: FxKind[]; x: number; y: number; big: boolean }) {
  const box = big ? 220 : 120;
  const ms = big ? 1700 : 1000;
  const anim = (delay: number) =>
    ({
      animationName: POP,
      animationDuration: `${ms}ms`,
      animationDelay: `${delay}ms`,
      animationTimingFunction: 'ease-out',
      animationFillMode: 'both',
      animationIterationCount: 1,
    }) as const;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {fx.map((f, i) => {
        const size = f === 'glow' ? box * 1.6 : f === 'aurora' ? box * 1.3 : box;
        const at = { position: 'absolute' as const, left: x - size / 2, top: y - size / 2, width: size, height: size, alignItems: 'center' as const, justifyContent: 'center' as const };
        return (
          <Animated.View key={f} style={[at, f === 'glow' && styles.screen, anim(i * 90)]}>
            {f === 'glow' ? <Glow size={size} /> : <Sprite id={f === 'aurora' ? 'fx-aurora-ring' : 'fx-confetti'} {...fit(f === 'aurora' ? 'fx-aurora-ring' : 'fx-confetti', size)} />}
          </Animated.View>
        );
      })}
    </View>
  );
}

function Glow({ size }: { size: number }) {
  const r = size / 2;
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id="zk-fx-glow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFF4C2" stopOpacity={0.95} />
          <Stop offset="0.3" stopColor="#FBBF24" stopOpacity={0.45} />
          <Stop offset="1" stopColor="#FF7A59" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={r} cy={r} rx={r} ry={r} fill="url(#zk-fx-glow)" />
    </Svg>
  );
}

const styles = StyleSheet.create({ screen: { mixBlendMode: 'screen' } });
