// Tam gün sandığı: haznenin sol altında bekler, dokununca yerinde açılır. Yeni ekran açmaz.

import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { Theme } from '@/constants/theme';
import { useGame } from '@/hooks/use-game';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { celebrate } from '@/lib/celebrate';
import type { Chest } from '@/shared/game';
import { openChest } from '@/store/settings-store';
import { ChestArt } from '@/glass/creatures';
import { useStyles, useTheme } from '@/theme/theme-context';
import { PixelSprite } from './pixel-sprite';
import { chestGrid } from './sprites';

const SHOW_MS = 2000;
const PX = 3;
const wiggle = {
  '0%': { transform: [{ rotate: '0deg' }] },
  '80%': { transform: [{ rotate: '0deg' }] },
  '85%': { transform: [{ rotate: '-7deg' }] },
  '90%': { transform: [{ rotate: '7deg' }] },
  '95%': { transform: [{ rotate: '-5deg' }] },
  '100%': { transform: [{ rotate: '0deg' }] },
} as const;

const NAME = { wood: 'Tahta sandık', silver: 'Gümüş sandık', gold: 'Altın sandık' } as const;

/** left/top: haznenin sol alt köşesi */
export function ChestSpot({ left, top }: { left: number; top: number }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  const { pending } = useGame();
  const [loot, setLoot] = useState<Chest | null>(null);
  const next = pending[0];
  const chest = loot ?? next;
  const grid = useMemo(() => (chest ? chestGrid(chest.kind, !!loot) : null), [chest, loot]);

  useEffect(() => {
    if (!loot) return;
    const off = setTimeout(() => setLoot(null), SHOW_MS);
    return () => clearTimeout(off);
  }, [loot]);

  if (!chest || !grid) return null;
  return (
    <View style={[styles.spot, { left: left - 6, top: top - 14 * PX - 4 }]}>
      {loot ? (
        <View style={styles.loot} accessibilityLiveRegion="polite">
          <Text style={styles.lootText}>+{loot.coins} sikke</Text>
          <Text style={styles.lootName}>{NAME[loot.kind]}</Text>
        </View>
      ) : null}
      <Pressable
        disabled={!!loot}
        hitSlop={6}
        onPress={() => {
          if (!next) return;
          setLoot(next);
          openChest(next.day);
          celebrate('goal');
        }}
        accessibilityRole="button"
        accessibilityLabel={`${NAME[chest.kind]}: aç${pending.length > 1 ? `, ${pending.length} sandık bekliyor` : ''}`}>
        <Animated.View style={!loot && !reduced && { animationName: wiggle, animationDuration: '2.4s', animationIterationCount: 'infinite' }}>
          {t.look === 'glass' ? <ChestArt kind={chest.kind} open={!!loot} size={16 * PX} /> : <PixelSprite grid={grid} size={PX} />}
        </Animated.View>
        {!loot && pending.length > 1 ? (
          <View style={styles.count}>
            <Text style={styles.countText}>{pending.length}</Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    spot: { position: 'absolute', zIndex: 2 },
    loot: { position: 'absolute', left: 0, bottom: 14 * PX + 6, minWidth: 120, padding: 6, backgroundColor: t.sheetBg, borderWidth: t.edge(3), borderColor: t.gold, borderRadius: t.r.sm, ...t.panel() },
    lootText: { color: t.text, fontSize: 16, fontWeight: '800' },
    lootName: { color: t.textDim, fontSize: 13, fontWeight: '600' },
    count: { position: 'absolute', right: -8, top: -6, minWidth: 22, height: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent, borderWidth: t.edge(2), borderColor: t.bg },
    countText: { color: t.onAccent, fontSize: 12, fontWeight: '800' },
  });
