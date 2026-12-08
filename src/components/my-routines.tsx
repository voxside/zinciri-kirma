// "Rutinlerim": tüm rutinler saat ve sıklıklarıyla, renkli kartlar. Dokununca adı, saati ve günleri düzenlenir.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { repeatLabel } from '@/lib/repeat';
import { ruleDueOn } from '@/shared/day-plan';
import { useAppStore } from '@/store/app-store';
import { useStyles } from '@/theme/theme-context';
import type { RecurringRule } from '@/types/models';
import { RuleSheet } from './rule-sheet';

/** Kart renkleri: beyaz yazıyla okunur, koyu ve canlı. Sıra rutinin konumuna göre döner. */
const CARD_COLORS = ['#0E8F8A', '#6A4BD1', '#2F6FE0', '#C9416A', '#D2711C', '#2B8A4E'];

const byTime = (a: RecurringRule, b: RecurringRule) =>
  (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') || (a.pinOrder ?? 0) - (b.pinOrder ?? 0) || a.title.localeCompare(b.title, 'tr');

export function MyRoutines({ onAdd }: { onAdd: () => void }) {
  const styles = useStyles(makeStyles);
  const rules = useAppStore((s) => s.rules);
  const tasks = useAppStore((s) => s.tasks);
  const today = useAppStore((s) => s.today);
  const [openId, setOpenId] = useState<string | null>(null);
  const list = rules.filter((r) => r.active && r.category === 'todo').sort(byTime);
  const open = list.find((r) => r.id === openId);

  const todayState = (r: RecurringRule) => {
    const copy = tasks.find((x) => x.ruleId === r.id && x.planDate === today && !x.hiddenAt);
    if (copy?.status === 'done') return 'Bugün yapıldı ✓';
    if (copy?.status === 'pending') return 'Bugün bekliyor';
    return ruleDueOn(r, today) ? 'Bugün' : 'Bugün yok';
  };

  if (list.length === 0)
    return (
      <Pressable onPress={onAdd} accessibilityRole="button" style={styles.empty}>
        <Text style={styles.emptyTitle}>Henüz rutin yok</Text>
        <Text style={styles.emptyText}>Her gün ya da belirli günlerde tekrarlayan küçük bir alışkanlık ekle. Dokun ve başla.</Text>
      </Pressable>
    );

  return (
    <View style={styles.grid}>
      {list.map((r, i) => {
        const bg = CARD_COLORS[i % CARD_COLORS.length];
        return (
          <Pressable
            key={r.id}
            onPress={() => {
              haptic.tap();
              setOpenId(r.id);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${r.title}, ${[r.dueTime, repeatLabel(r)].filter(Boolean).join(', ')}`}
            accessibilityHint="Dokun: adını, saatini ve günlerini düzenle"
            style={({ pressed }) => [styles.card, { backgroundColor: bg }, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}>
            <View style={styles.top}>
              <Text style={styles.time}>{r.dueTime ?? 'Gün içinde'}</Text>
              <Text style={styles.edit}>Düzenle ›</Text>
            </View>
            <Text style={styles.title} numberOfLines={2}>
              {r.title}
            </Text>
            <View style={styles.bottom}>
              <Text style={styles.freq} numberOfLines={1}>
                {repeatLabel(r)}
              </Text>
              <Text style={styles.state}>{todayState(r)}</Text>
            </View>
          </Pressable>
        );
      })}
      {open ? <RuleSheet key={open.id} rule={open} onClose={() => setOpenId(null)} /> : null}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    grid: { gap: S.sm },
    card: { padding: S.lg, borderRadius: t.r.lg, gap: 6, boxShadow: '0 4px 12px rgba(0,0,0,0.18)' },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    time: { color: '#fff', fontSize: 22, fontWeight: '900', letterSpacing: 0.5 },
    edit: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '800' },
    title: { color: '#fff', fontSize: 19, fontWeight: '900', lineHeight: 24 },
    bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.sm },
    freq: { color: 'rgba(255,255,255,0.92)', fontSize: 13, fontWeight: '800', flexShrink: 1 },
    state: { color: '#fff', fontSize: 12, fontWeight: '800', backgroundColor: 'rgba(0,0,0,0.22)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: t.round(10), overflow: 'hidden' },
    empty: { padding: S.lg, borderRadius: t.r.lg, backgroundColor: t.surface, borderWidth: t.edge(1), borderColor: t.border, gap: 4, ...t.panel() },
    emptyTitle: { color: t.text, fontSize: 16, fontWeight: '800' },
    emptyText: { color: t.textDim, fontSize: 14, lineHeight: 20 },
  });
