import { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InterestCard } from '@/components/interest-card';
import { InterestSheet } from '@/components/interest-sheet';
import { Fab } from '@/components/ui';
import { MaxContentWidth, R, S, type Theme } from '@/constants/theme';
import { useInterestWeeks } from '@/hooks/use-interests';
import { usePets } from '@/hooks/use-pets';
import { useStyles } from '@/theme/theme-context';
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
        <Text style={styles.sub}>Uzun vadeli ilgi alanların. Haftalık hedef Pazar gecesine kadar dolarsa halka mühürlenir.</Text>
        {list.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              Henüz ilgi alanı yok. + ile ilkini ekle: takı tasarımı, müzik, yazılım… Haftalık bir süre hedefi ver, gerisini biriktir.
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
      <Fab label="Yeni ilgi alanı ekle" onPress={() => setTarget({})} />
      <InterestSheet target={target} onClose={() => setTarget(null)} />
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.bg },
    content: { paddingHorizontal: S.lg, paddingBottom: 120, width: '100%', alignSelf: 'center', gap: S.md },
    title: { color: t.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
    sub: { color: t.textDim, fontSize: 14, lineHeight: 20 },
    empty: { padding: S.xl, borderRadius: R.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: t.border },
    emptyText: { color: t.textDim, fontSize: 15, lineHeight: 22, textAlign: 'center' },
    columns: { flexDirection: 'row', gap: S.md, alignItems: 'flex-start' },
    column: { flex: 1, minWidth: 0, gap: S.md },
  });
