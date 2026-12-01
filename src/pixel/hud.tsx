// Ana sayfanın üst bilgisi: seviye, TP çubuğu, sikke; bir iş bitince kısa "+30 TP" yazısı.

import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { useCelebration } from '@/lib/celebrate';
import { levelOf, totalXp, type XpDay } from '@/shared/game';
import { useStyles } from '@/theme/theme-context';
import { PixelSprite } from './pixel-sprite';
import { coinGrid } from './sprites';

const COIN = coinGrid();

export function Hud({ days, today, live }: { days: Record<string, XpDay>; today: string; live: XpDay }) {
  const styles = useStyles(makeStyles);
  const xp = useMemo(() => totalXp(days, today, live), [days, today, live]);
  const lv = levelOf(xp);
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
      <Text style={styles.level}>Sv {lv.level}</Text>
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
      <View style={styles.coins} accessibilityLabel={`${lv.coins} sikke`}>
        <PixelSprite grid={COIN} size={2} />
        <Text style={styles.coinText}>{lv.coins}</Text>
      </View>
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingHorizontal: S.lg, marginTop: S.sm },
    level: { color: t.text, fontWeight: '800', fontSize: 16 },
    track: { flex: 1, height: 22, justifyContent: 'center', backgroundColor: t.surface2, borderWidth: 2, borderColor: t.border, overflow: 'hidden' },
    fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: t.primary, opacity: t.mode === 'night' ? 0.55 : 0.5 },
    gain: { color: t.text, fontWeight: '800', fontSize: 12.5, textAlign: 'center' },
    coins: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    coinText: { color: t.text, fontWeight: '800', fontSize: 15 },
  });
