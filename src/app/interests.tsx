import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ChevronIcon, SparkleIcon } from '@/components/icons';
import { checkCoachAccess, useCoachAccess } from '@/lib/coach';
import { haptic } from '@/lib/haptics';
import { useSyncStatus } from '@/lib/sync';

import { InterestCard } from '@/components/interest-card';
import { InterestSheet } from '@/components/interest-sheet';
import { Fab } from '@/components/ui';
import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { useInterestWeeks } from '@/hooks/use-interests';
import { usePets } from '@/hooks/use-pets';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { Interest } from '@/types/models';

const TWO_COLUMNS = 900;

export default function InterestsScreen() {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= TWO_COLUMNS;
  const list = useInterestWeeks();
  const pets = usePets();
  const [target, setTarget] = useState<{ interest?: Interest } | null>(null);
  const columns = wide ? [list.filter((_, i) => i % 2 === 0), list.filter((_, i) => i % 2 === 1)] : [list];

  return (
    <View style={styles.screen}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + S.md, maxWidth: wide ? MaxContentWidth * 2 : MaxContentWidth }]}>
        <Text style={styles.title}>Gelişim</Text>
        <CoachEntry />
        {list.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              Henüz ilgi alanı yok. Öğrenmek ya da geliştirmek istediğin bir şeyi + ile ekle; her ilgi alanının kendi peti olur.
            </Text>
          </View>
        ) : (
          <View style={styles.columns}>
            {columns.map((col, i) => (
              <View key={i} style={styles.column}>
                {col.map((x) => (
                  <InterestCard key={x.interest.id} data={x} pet={pets.find((p) => p.interest.id === x.interest.id)} onEdit={() => setTarget({ interest: x.interest })} />
                ))}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      <Fab label="Yeni ilgi alanı ekle" maxWidth={wide ? MaxContentWidth * 2 : MaxContentWidth} onPress={() => setTarget({})} />
      <InterestSheet target={target} onClose={() => setTarget(null)} />
    </View>
  );
}

/** Koç'a giriş; yalnızca koçu açık hesaplarda görünür. */
function CoachEntry() {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const status = useSyncStatus((s) => s.status);
  const signedIn = status !== 'off' && status !== 'signed_out';
  const allowed = useCoachAccess((s) => s.allowed);
  useEffect(() => {
    void checkCoachAccess();
  }, [signedIn]);
  if (!signedIn || !allowed) return null;
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        router.navigate('/coach');
      }}
      accessibilityRole="button"
      accessibilityLabel="Koç"
      style={({ pressed }) => [styles.coach, pressed && { opacity: 0.7 }]}>
      <SparkleIcon size={24} color={t.primary} />
      <View style={{ flex: 1 }}>
        <Text style={styles.coachTitle}>Koç</Text>
        <Text style={styles.sub}>Yol haritası, haftalık takip ve sorular</Text>
      </View>
      <ChevronIcon />
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.screen },
    content: { paddingHorizontal: S.lg, paddingBottom: 120, width: '100%', alignSelf: 'center', gap: S.md },
    title: { color: t.text, ...t.type.display },
    sub: { color: t.textDim, fontSize: 14, lineHeight: 20 },
    coach: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.md,
      minHeight: 64,
      padding: S.md,
      borderRadius: t.r.lg,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.primary,
      ...t.panel(),
    },
    coachTitle: { color: t.text, fontSize: 16, fontWeight: '800' },
    empty: { padding: S.xl, borderRadius: t.r.lg, borderWidth: t.edge(1), borderStyle: 'dashed', borderColor: t.border },
    emptyText: { color: t.textDim, fontSize: 15, lineHeight: 22, textAlign: 'center' },
    columns: { flexDirection: 'row', gap: S.md, alignItems: 'flex-start' },
    column: { flex: 1, minWidth: 0, gap: S.md },
  });
