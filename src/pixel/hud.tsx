// Ana sayfanın üst bilgisi: seviye, TP çubuğu, Halka bakiyesi (dokun: market); bir iş bitince kısa "+30 TP" yazısı.

import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { useMarket } from '@/hooks/use-market';
import { useCelebration } from '@/lib/celebrate';
import { haptic } from '@/lib/haptics';
import { levelOf } from '@/shared/game';
import { useStyles } from '@/theme/theme-context';
import { CoinArt } from '@/glass/creatures';

export function Hud({ onMarket }: { onMarket: () => void }) {
  const styles = useStyles(makeStyles);
  const { game: lv, rows } = useMarket();
  const canBuy = rows.some((r) => r.offer === 'ready' && !r.item.daily && !r.item.series);
  const { xp } = lv;
  const { seq } = useCelebration();
  const prev = useRef({ xp, seq });
  const [gain, setGain] = useState('');

  // Yalnızca kullanıcının bitirdiği iş yazı çıkarır; eşitleme ve gün dönümü çıkarmaz.
  useEffect(() => {
    const before = prev.current;
    if (before.xp === xp && before.seq === seq) return;
    const plus = xp - before.xp;
    const mine = seq !== before.seq && plus > 0;
    const up = levelOf(before.xp).level < levelOf(xp).level;
    prev.current = { xp, seq };
    const on = setTimeout(() => setGain(mine ? `${up ? `Seviye ${levelOf(xp).level}! ` : ''}+${plus} TP` : ''), 0);
    const off = setTimeout(() => setGain(''), 1800);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
    };
  }, [xp, seq]);

  return (
    <View style={styles.row}>
      <Text style={styles.level}>Seviye {lv.level}</Text>
      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityLabel={`Seviye ${lv.level}, ${lv.into} / ${lv.need} TP`}
        aria-valuemin={0}
        aria-valuemax={lv.need}
        aria-valuenow={lv.into}>
        <View style={[styles.fill, { width: `${(lv.into / lv.need) * 100}%` }]} />
        <Text style={styles.gain} accessibilityLiveRegion="polite" numberOfLines={1}>
          {gain || `${lv.into} / ${lv.need}`}
        </Text>
      </View>
      <Pressable
        onPress={() => {
          haptic.tap();
          onMarket();
        }}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={`${lv.coins} Halka, marketi aç${canBuy ? ', alabileceğin ürün var' : ''}`}
        style={({ pressed }) => [styles.coins, pressed && { opacity: 0.6 }]}>
        <CoinArt />
        <Text style={styles.coinText}>{lv.coins.toLocaleString('tr-TR')}</Text>
        {canBuy ? <View style={styles.dot} /> : null}
      </Pressable>
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingHorizontal: S.lg, marginTop: S.sm },
    level: { color: t.text, ...t.type.num, fontSize: 16 },
    track: { flex: 1, height: 22, justifyContent: 'center', backgroundColor: t.surface2, borderWidth: t.edge(2), borderColor: t.border, borderRadius: t.r.pill, overflow: 'hidden' },
    fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: t.primary, opacity: t.mode === 'night' ? 0.55 : 0.5 },
    gain: { color: t.text, ...t.type.num, fontSize: 13, textAlign: 'center' },
    coins: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    dot: { position: 'absolute', left: 11, top: -3, width: 9, height: 9, borderRadius: t.r.pill, backgroundColor: t.accent, borderWidth: t.edge(1), borderColor: t.bg },
    coinText: { color: t.text, ...t.type.num, fontSize: 15 },
  });
