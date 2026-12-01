// Oyun efektleri: parmağın yanından uçan "+30 TP" ve seviye atlama afişi. Hangi sekmede olunursa olunsun çalışır;
// dokunuşu engellemez, kendiliğinden kaybolur. Yalnızca kullanıcının bitirdiği iş tetikler.

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { S, type Theme } from '@/constants/theme';
import { useGame } from '@/hooks/use-game';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useCelebration } from '@/lib/celebrate';
import { recentTap } from '@/lib/last-tap';
import { levelOf } from '@/shared/game';
import { usePrefs } from '@/store/settings-store';
import { useStyles } from '@/theme/theme-context';
import { Overlay } from './overlay';
import { CoinArt } from '@/glass/creatures';
import { KorArt } from '@/glass/wardrobe';

interface Fx {
  id: number;
  plus: number;
  /** Kazanılan Halka ve içindeki kıvılcım */
  coins: number;
  spark: number;
  x: number;
  y: number;
  /** Yeni seviye; atlanmadıysa null */
  level: number | null;
}

const FLY_MS = 1100;
const BANNER_MS = 2800;

export function GameFx() {
  const pixel = usePrefs().look !== 'classic';
  const { xp, economy } = useGame();
  const coins = economy.minted;
  const spark = economy.today.spark;
  const { seq } = useCelebration();
  const { width, height } = useWindowDimensions();
  const prev = useRef({ xp, seq, coins, spark });
  const [fx, setFx] = useState<Fx | null>(null);

  useEffect(() => {
    const before = prev.current;
    if (before.xp === xp && before.seq === seq) return;
    prev.current = { xp, seq, coins, spark };
    const plus = xp - before.xp;
    if (!pixel || seq === before.seq || plus <= 0) return;
    const tap = recentTap();
    const level = levelOf(xp).level;
    const next: Fx = { id: seq, plus, coins: coins - before.coins, spark: spark - before.spark, x: tap?.x ?? width / 2, y: tap?.y ?? height * 0.6, level: level > levelOf(before.xp).level ? level : null };
    const on = setTimeout(() => setFx(next), 0);
    return () => clearTimeout(on);
  }, [xp, seq, coins, spark, pixel, width, height]);

  useEffect(() => {
    if (!fx) return;
    const off = setTimeout(() => setFx(null), fx.level ? BANNER_MS : FLY_MS + 100);
    return () => clearTimeout(off);
  }, [fx]);

  if (!fx) return null;
  return (
    <Overlay>
      <Fly key={`f${fx.id}`} fx={fx} width={width} />
      {fx.level ? <Banner key={`b${fx.id}`} level={fx.level} /> : null}
    </Overlay>
  );
}

function Fly({ fx, width }: { fx: Fx; width: number }) {
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    v.set(withTiming(1, { duration: FLY_MS }));
  }, [v]);
  const style = useAnimatedStyle(() => {
    const p = v.get();
    return { opacity: p < 0.6 ? 1 : (1 - p) / 0.4, transform: [{ translateY: reduced ? 0 : -70 * p }] };
  });
  // Ekran kenarından taşmasın.
  const left = Math.max(8, Math.min(width - 98, fx.x - 45));
  return (
    <Animated.View style={[styles.fly, { left, top: Math.max(60, fx.y - 44) }, style]}>
      <Text style={styles.flyText}>+{fx.plus} TP</Text>
      {fx.coins > 0 ? (
        <View style={styles.flyRow}>
          <CoinArt />
          <Text style={styles.flyText}>+{fx.coins}</Text>
        </View>
      ) : null}
      {fx.spark > 0 ? <Text style={styles.spark}>Kıvılcım +{fx.spark}</Text> : null}
    </Animated.View>
  );
}

function Banner({ level }: { level: number }) {
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    v.set(
      withSequence(
        reduced ? withTiming(1, { duration: 120 }) : withSpring(1, { damping: 11, stiffness: 170 }),
        withDelay(BANNER_MS - 1000, withTiming(0, { duration: 260 })),
      ),
    );
  }, [v, reduced]);
  const style = useAnimatedStyle(() => {
    const p = v.get();
    return { opacity: Math.min(1, p * 1.5), transform: [{ translateY: reduced ? 0 : (1 - p) * -60 }, { scale: reduced ? 1 : 0.8 + 0.2 * p }] };
  });
  return (
    <View style={styles.bannerWrap}>
      <Animated.View style={[styles.banner, style]} accessibilityLiveRegion="assertive" accessibilityLabel={`Seviye ${level} oldun`}>
        <KorArt mood="joy" size={76} />
        <View>
          <Text style={styles.bannerTop}>Seviye atladın</Text>
          <View style={styles.bannerRow}>
            <Text style={styles.bannerLevel}>Sv {level}</Text>
            <CoinArt />
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    fly: { position: 'absolute', minWidth: 90, alignItems: 'center', paddingVertical: 4, paddingHorizontal: 8, backgroundColor: t.sheetBg, borderWidth: t.edge(3), borderColor: t.accent, borderRadius: t.r.pill, ...t.panel() },
    flyRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    spark: { color: t.accentText, fontSize: 13, fontWeight: '800' },
    flyText: { color: t.text, fontSize: 16, fontWeight: '800' },
    bannerWrap: { position: 'absolute', left: 0, right: 0, top: 70, alignItems: 'center' },
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.md,
      paddingHorizontal: S.lg,
      paddingVertical: S.sm,
      backgroundColor: t.sheetBg,
      borderWidth: t.edge(4),
      borderColor: t.gold,
      borderRadius: t.r.lg,
      ...t.panel(),
    },
    bannerTop: { color: t.textDim, fontSize: 14, fontWeight: '800' },
    bannerRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    bannerLevel: { color: t.text, fontSize: 30, fontWeight: '900' },
  });
