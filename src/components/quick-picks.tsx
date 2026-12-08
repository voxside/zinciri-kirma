// Hızlı seçim kartları (ikonlu, her biri kendi renginde). İlk kurulumda büyük, ekleme panelinde küçük gösterilir.

import { Pressable, StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import type { QuickPick } from '@/shared/quick-picks';
import { useStyles, useTheme } from '@/theme/theme-context';

export function QuickPicks({
  picks,
  selected,
  selectedList,
  onPick,
  large,
}: {
  picks: readonly QuickPick[];
  /** Seçili kartın başlığı */
  selected?: string;
  /** Çoklu seçim: seçili başlıklar */
  selectedList?: readonly string[];
  onPick: (p: QuickPick) => void;
  large?: boolean;
}) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.wrap}>
      {picks.map((p) => {
        const on = selected === p.title || !!selectedList?.includes(p.title);
        return (
          <Pressable
            key={p.label}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            aria-selected={on}
            accessibilityLabel={p.label}
            onPress={() => {
              haptic.tap();
              onPick(p);
            }}
            style={({ pressed }) => [
              styles.card,
              large && styles.cardLarge,
              { borderColor: on ? p.color : t.border },
              on && { backgroundColor: p.color + '22' },
              pressed && { opacity: 0.8 },
            ]}>
            <View style={[styles.badge, large && styles.badgeLarge, { backgroundColor: p.color + '2E' }]}>
              <Text style={large ? styles.emojiLarge : styles.emoji}>{p.emoji}</Text>
            </View>
            <Text style={[styles.label, large && styles.labelLarge, on && { color: p.color }]} numberOfLines={large ? 2 : 1}>
              {p.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.sm,
      paddingVertical: S.xs + 2,
      paddingLeft: S.xs + 2,
      paddingRight: S.md,
      borderRadius: t.r.pill,
      borderWidth: t.edge(1),
      backgroundColor: t.surface,
    },
    cardLarge: { flexBasis: '47%', flexGrow: 1, paddingVertical: S.md, paddingLeft: S.md, borderRadius: t.r.md },
    badge: { width: 26, height: 26, borderRadius: t.r.pill, alignItems: 'center', justifyContent: 'center' },
    badgeLarge: { width: 40, height: 40 },
    emoji: { fontSize: 14 },
    emojiLarge: { fontSize: 20 },
    label: { color: t.text, fontSize: 13, fontWeight: '700', flexShrink: 1 },
    labelLarge: { fontSize: 15 },
  });
