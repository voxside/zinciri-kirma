// Tekrar ve gün seçimi: aralık, haftanın günleri, ayın günleri veya takvimden tek tek tarih.
// Seçim, alttaki takvimde anında işaretlenir.

import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { type RepeatMode, type RepeatValue, repeatProblem, ruleRepeat } from '@/lib/repeat';
import { monthOf } from '@/shared/calendar';
import { ruleDueOn } from '@/shared/day-plan';
import { WEEK_ORDER, WEEKDAY_ABBR } from '@/shared/schedule';
import { useStyles, useTheme } from '@/theme/theme-context';
import { REPEAT_LABEL } from '@/types/models';
import { MonthGrid } from './month-grid';
import { Chip } from './pickers';

const MODES: { mode: RepeatMode; label: string }[] = [
  { mode: 'once', label: 'Tek sefer' },
  { mode: '1', label: REPEAT_LABEL[1] },
  { mode: 'week', label: 'Haftanın günleri' },
  { mode: 'month', label: 'Ayın günleri' },
  { mode: 'dates', label: 'Takvimden seç' },
  { mode: '3', label: REPEAT_LABEL[3] },
  { mode: '7', label: REPEAT_LABEL[7] },
  { mode: '14', label: REPEAT_LABEL[14] },
];

const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

export function RepeatPanel({
  value,
  onChange,
  today,
  allowOnce = true,
  anchor,
}: {
  value: RepeatValue;
  onChange: (v: RepeatValue) => void;
  today: string;
  allowOnce?: boolean;
  /** Önizlemenin başladığı gün (değişmemiş kuralda kendi başlangıcı) */
  anchor?: string;
}) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const [month, setMonth] = useState(monthOf(value.mode === 'dates' && value.dates[0] ? value.dates[0] : today));
  const preview = useMemo(() => {
    const r = ruleRepeat(value);
    return r ? { id: '', active: true, anchorDate: anchor ?? today, ...r } : null;
  }, [value, anchor, today]);
  const problem = repeatProblem(value);
  const dates = value.mode === 'dates';

  return (
    <View style={{ gap: S.md }}>
      <View style={styles.chips}>
        {MODES.filter((m) => allowOnce || m.mode !== 'once').map((m) => (
          <Chip key={m.mode} label={m.label} active={value.mode === m.mode} onPress={() => onChange({ ...value, mode: m.mode })} />
        ))}
      </View>

      {value.mode === 'week' ? (
        <View style={styles.row}>
          {WEEK_ORDER.map((d) => (
            <Toggle key={d} label={WEEKDAY_ABBR[d]} on={value.week.includes(d)} onPress={() => onChange({ ...value, week: toggle(value.week, d) })} />
          ))}
        </View>
      ) : null}

      {value.mode === 'month' ? (
        <>
          <View style={styles.grid}>
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <View key={d} style={styles.cell}>
                <Toggle label={String(d)} on={value.month.includes(d)} onPress={() => onChange({ ...value, month: toggle(value.month, d) })} />
              </View>
            ))}
          </View>
          <Text style={styles.hint}>29–31 seçersen kısa aylarda ayın son günü geçerli olur.</Text>
        </>
      ) : null}

      {value.mode !== 'once' ? (
        <View style={styles.calendar}>
          <MonthGrid
            compact
            month={month}
            onMonthChange={setMonth}
            today={today}
            onPress={dates ? (d) => onChange({ ...value, dates: toggle(value.dates, d) }) : undefined}
            disabled={dates ? (d) => d < today && !value.dates.includes(d) : undefined}
            look={(d) =>
              preview && ruleDueOn(preview, d) ? { fill: t.primarySoft, ring: t.primary, label: 'seçili' } : undefined
            }
          />
          {dates ? <Text style={styles.hint}>Günlere dokunarak seç. Yapılmayan seçili gün ertesi güne devreder.</Text> : null}
          {value.mode === 'week' || value.mode === 'month' ? (
            <Text style={styles.hint}>Yalnızca bu günlerde listene düşer; kaçan gün ertesi güne devretmez.</Text>
          ) : null}
        </View>
      ) : null}
      {problem ? <Text style={styles.problem}>{problem}</Text> : null}
    </View>
  );
}

function Toggle({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      style={[styles.toggle, on && styles.toggleOn]}>
      <Text style={[styles.toggleText, on && styles.toggleTextOn]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    row: { flexDirection: 'row', gap: 4 },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    cell: { width: `${100 / 7}%`, padding: 2, flexDirection: 'row' },
    toggle: {
      flex: 1,
      minHeight: 42,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: t.r.sm,
      borderWidth: t.edge(1.5),
      borderColor: t.border,
      backgroundColor: t.surface,
      ...t.panel(),
    },
    toggleOn: { borderColor: t.primary, backgroundColor: t.primarySoft },
    toggleText: { color: t.textDim, fontSize: 14, fontWeight: '700' },
    toggleTextOn: { color: t.text },
    calendar: { gap: S.sm, padding: S.sm, borderRadius: t.r.md, borderWidth: t.edge(1), borderColor: t.border, backgroundColor: t.bg },
    hint: { color: t.textDim, fontSize: 13, lineHeight: 17 },
    problem: { color: t.danger, fontSize: 13, fontWeight: '700' },
  });
