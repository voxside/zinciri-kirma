// Zincir emojisi göstergesi: 🔗 halkaları zincir uzadıkça çoğalır; renkli parıltı güçlenir (turkuaz → mercan → altın).
// Yeni halka gelince küçük bir sıçrayışla eklenir. `demo`: tanıtım ekranında halkalar kendiliğinden 1'den 7'ye uzar.
// Kural: src/shared/chain-meter.ts

import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { Theme } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { chainMeter, chainMeterLabel, type ChainTier, LINK_DAYS } from '@/shared/chain-meter';
import { useStyles } from '@/theme/theme-context';

const GLOW: Record<ChainTier, { color: string; radius: number; tint: string }> = {
  none: { color: 'transparent', radius: 0, tint: 'transparent' },
  start: { color: 'rgba(45,212,191,0.75)', radius: 6, tint: 'rgba(45,212,191,0.16)' },
  warm: { color: 'rgba(255,122,89,0.8)', radius: 8, tint: 'rgba(255,122,89,0.16)' },
  hot: { color: 'rgba(255,122,89,0.95)', radius: 12, tint: 'rgba(255,122,89,0.22)' },
  gold: { color: 'rgba(251,191,36,1)', radius: 14, tint: 'rgba(251,191,36,0.24)' },
};

const POP = { '0%': { opacity: 0, transform: [{ scale: 0.2 }, { rotate: '-40deg' }] }, '70%': { opacity: 1, transform: [{ scale: 1.25 }, { rotate: '8deg' }] }, '100%': { opacity: 1, transform: [{ scale: 1 }, { rotate: '0deg' }] } } as const;
const BEAT = { '0%': { transform: [{ scale: 1 }] }, '50%': { transform: [{ scale: 1.14 }] }, '100%': { transform: [{ scale: 1 }] } } as const;

export function ChainMeter({ streak, size = 15, demo = false }: { streak: number; size?: number; demo?: boolean }) {
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  // Tanıtım: her 900 ms'de bir sonraki basamağa, sonunda başa döner.
  useEffect(() => {
    if (!demo || reduced) return;
    const id = setInterval(() => setStep((s) => (s + 1) % (LINK_DAYS.length + 2)), 900);
    return () => clearInterval(id);
  }, [demo, reduced]);
  const days = demo ? (reduced ? 30 : (LINK_DAYS[Math.min(step, LINK_DAYS.length - 1)] ?? 1)) : streak;
  const m = chainMeter(days);
  const glow = GLOW[m.tier];
  const shown = Math.max(1, m.links);
  const overlap = -size * 0.3;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={demo ? 'Zincir uzadıkça halkalar çoğalır' : chainMeterLabel(m)}
      nativeID={demo ? undefined : 'zk-chain-meter'}
      style={[styles.row, { backgroundColor: glow.tint, paddingHorizontal: size * 0.45, paddingVertical: size * 0.18 }]}>
      {Array.from({ length: shown }, (_, i) => {
        const last = i === shown - 1;
        return (
          <Animated.Text
            key={i}
            style={[
              { fontSize: size, lineHeight: size * 1.25, marginLeft: i ? overlap : 0, opacity: m.links ? 1 : 0.35, textShadowColor: glow.color, textShadowRadius: glow.radius, textShadowOffset: { width: 0, height: 0 } },
              !reduced && { animationName: POP, animationDuration: '0.45s', animationDelay: `${demo ? 0 : i * 0.07}s`, animationFillMode: 'both' },
              !reduced && last && m.tier !== 'none' && m.tier !== 'start' && { animationName: [POP, BEAT], animationDuration: ['0.45s', m.tier === 'gold' ? '1.6s' : '2.4s'], animationDelay: [`${demo ? 0 : i * 0.07}s`, '0.5s'], animationIterationCount: [1, 'infinite'], animationFillMode: 'both' },
            ]}>
            🔗
          </Animated.Text>
        );
      })}
      {demo ? <Text style={[styles.days, { fontSize: size * 0.8, color: glow.color === 'transparent' ? '#A7B4C8' : glow.color }]}>{m.days} gün</Text> : null}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', borderRadius: t.r.pill },
    days: { marginLeft: 8, fontWeight: '800', fontVariant: ['tabular-nums'] },
  });
