// Alınacaklar sayfasında ayrı kart: Fuzuli ("şart değil ama gözüm kaldı"). Hızlı ekle, işaretle, tek dokunuşla
// Alınacaklar'a taşı. Kurallar: src/shared/fuzuli.ts

import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { FUZULI_SUBTITLE, FUZULI_TITLE, moveToFuzuli, newFuzuli } from '@/shared/fuzuli';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { Task } from '@/types/models';
import { CartIcon, PlusIcon, SparkleIcon } from './icons';
import { TaskItem } from './task-item';

/** Alınacak ile Fuzuli arasında tek dokunuşla taşıma düğmesi */
export function MoveChip({ task, toFuzuli }: { task: Task; toFuzuli: boolean }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const updateTask = useAppStore((s) => s.updateTask);
  const color = toFuzuli ? FUZULI_COLOR : t.cat.shopping;
  return (
    <Pressable
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={toFuzuli ? `${task.title}: Fuzuli'ye taşı` : `${task.title}: Alınacaklar'a taşı`}
      onPress={() => {
        haptic.tap();
        updateTask(task.id, moveToFuzuli(toFuzuli));
      }}
      style={({ pressed }) => [styles.chip, { borderColor: color }, pressed && { opacity: 0.6 }]}>
      {toFuzuli ? <SparkleIcon size={12} color={color} /> : <CartIcon size={12} color={color} />}
      <Text style={[styles.chipText, { color }]}>{toFuzuli ? 'Fuzuli' : 'Listeye'}</Text>
    </Pressable>
  );
}

/** Fuzuli rengi: paletin lavantası */
const FUZULI_COLOR = '#A78BFA';

export function FuzuliCard({ items, onOpenActions }: { items: Task[]; onOpenActions: (task: Task) => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const addTask = useAppStore((s) => s.addTask);
  const [draft, setDraft] = useState('');
  const add = () => {
    const title = draft.trim();
    if (!title) return;
    haptic.tap();
    addTask(newFuzuli(title));
    setDraft('');
  };

  return (
    <View style={styles.card} accessibilityLabel={`${FUZULI_TITLE}: ${FUZULI_SUBTITLE}`}>
      <View style={styles.head}>
        <View style={styles.badge}>
          <SparkleIcon size={16} color={FUZULI_COLOR} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            {FUZULI_TITLE}
            {items.length ? <Text style={styles.count}> · {items.length}</Text> : null}
          </Text>
          <Text style={styles.subtitle}>{FUZULI_SUBTITLE}</Text>
        </View>
      </View>

      <View style={styles.addRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={add}
          placeholder="Gözüne ne kestirdin?"
          placeholderTextColor={t.textFaint}
          returnKeyType="done"
          maxLength={120}
          accessibilityLabel="Fuzuli'ye ekle"
          style={styles.input}
        />
        <Pressable
          onPress={add}
          disabled={!draft.trim()}
          accessibilityRole="button"
          accessibilityLabel="Ekle"
          style={({ pressed }) => [styles.addBtn, !draft.trim() && { opacity: 0.45 }, pressed && { opacity: 0.7 }]}>
          <PlusIcon size={18} color="#14192D" />
        </Pressable>
      </View>

      {items.length ? (
        <View style={styles.list}>
          {items.map((x) => (
            <TaskItem key={x.id} task={x} onOpenActions={onOpenActions} trailing={<MoveChip task={x} toFuzuli={false} />} />
          ))}
        </View>
      ) : (
        <Text style={styles.empty}>Henüz gözünü alan bir şey yok. Aklına geleni buraya bırak, acelesi yok.</Text>
      )}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      marginTop: S.xl,
      padding: S.md,
      gap: S.md,
      borderRadius: t.r.lg,
      backgroundColor: t.mode === 'night' ? 'rgba(167,139,250,0.12)' : 'rgba(255,255,255,0.42)',
      ...t.panel(),
    },
    head: { flexDirection: 'row', alignItems: 'center', gap: S.md },
    badge: {
      width: 36,
      height: 36,
      borderRadius: t.round(18),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(167,139,250,0.22)',
    },
    title: { color: t.mode === 'night' ? FUZULI_COLOR : '#5B3FC4', ...t.type.title },
    count: { color: t.textDim, fontWeight: '700' },
    subtitle: { color: t.textDim, fontSize: 13, fontWeight: '600', fontStyle: 'italic' },
    addRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    input: {
      flex: 1,
      minHeight: 44,
      paddingHorizontal: S.md,
      borderRadius: t.r.md,
      backgroundColor: t.well,
      color: t.text,
      fontSize: 15,
      fontWeight: '600',
      ...t.sunken(),
    },
    addBtn: {
      width: 44,
      height: 44,
      borderRadius: t.round(22),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: FUZULI_COLOR,
    },
    list: { gap: S.sm },
    empty: { color: t.textDim, fontSize: 13, lineHeight: 18, textAlign: 'center', paddingVertical: S.sm },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 28,
      paddingHorizontal: S.sm,
      borderRadius: t.r.pill,
      borderWidth: t.edge(1.5),
    },
    chipText: { fontSize: 12, fontWeight: '800' },
  });
