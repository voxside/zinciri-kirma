// Ay ızgarası: takvim ekranı, gün seçici ve tekrar önizlemesi aynı parçayı kullanır.

import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { formatLongDate } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { monthLabel, monthOf, monthWeeks, shiftMonth } from '@/shared/calendar';
import { useStyles, useTheme } from '@/theme/theme-context';

const HEAD = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

export interface DayLook {
  /** Rozet noktaları (renk) */
  dots?: string[];
  /** Dolgu / çerçeve rengi (zincir durumu ya da seçim) */
  fill?: string;
  ring?: string;
  /** Ekran okuyucu eki */
  label?: string;
}

interface Props {
  month: string;
  today: string;
  onMonthChange?: (m: string) => void;
  onPress?: (day: string) => void;
  selected?: string;
  look?: (day: string) => DayLook | undefined;
  disabled?: (day: string) => boolean;
  /** Verilirse ay yerine bu haftalar çizilir (hafta görünümü). */
  weeks?: string[][];
  title?: string;
  onStep?: (dir: 1 | -1) => void;
  compact?: boolean;
}

export function MonthGrid({ month, today, onMonthChange, onPress, selected, look, disabled, weeks, title, onStep, compact }: Props) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const rows = useMemo(() => weeks ?? monthWeeks(month), [weeks, month]);
  const step = (dir: 1 | -1) => {
    haptic.tap();
    if (onStep) onStep(dir);
    else onMonthChange?.(shiftMonth(month, dir));
  };

  return (
    <View style={{ gap: S.sm }}>
      <View style={styles.head}>
        <Pressable onPress={() => step(-1)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Önceki" style={styles.nav}>
          <Text style={styles.navText}>‹</Text>
        </Pressable>
        <Text style={styles.month} accessibilityLiveRegion="polite">
          {title ?? monthLabel(month)}
        </Text>
        <Pressable onPress={() => step(1)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Sonraki" style={styles.nav}>
          <Text style={styles.navText}>›</Text>
        </Pressable>
      </View>
      <View style={styles.week}>
        {HEAD.map((h) => (
          <Text key={h} style={styles.weekday}>
            {h}
          </Text>
        ))}
      </View>
      {rows.map((row) => (
        <View key={row[0]} style={styles.week}>
          {row.map((day) => {
            const outside = !weeks && monthOf(day) !== month;
            const l = look?.(day);
            const off = disabled?.(day);
            const isToday = day === today;
            return (
              <Pressable
                key={day}
                disabled={!onPress || off}
                onPress={() => {
                  haptic.tap();
                  onPress?.(day);
                }}
                accessibilityRole="button"
                aria-selected={day === selected}
                aria-disabled={!!off}
                accessibilityLabel={[formatLongDate(day), isToday && 'bugün', l?.label].filter(Boolean).join(', ')}
                style={[
                  styles.day,
                  compact && styles.dayCompact,
                  l?.fill ? { backgroundColor: l.fill } : null,
                  l?.ring ? { borderColor: l.ring } : null,
                  day === selected && { borderColor: t.text, borderWidth: t.edge(2) },
                  (outside || off) && { opacity: 0.35 },
                ]}>
                <Text style={[styles.num, isToday && styles.today]}>{Number(day.slice(8))}</Text>
                {compact ? null : (
                  <View style={styles.dots}>
                    {(l?.dots ?? []).slice(0, 4).map((c, i) => (
                      <View key={i} style={[styles.dot, { backgroundColor: c }]} />
                    ))}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    nav: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: t.round(22), backgroundColor: t.surface2 },
    navText: { color: t.text, fontSize: 24, fontWeight: '700', lineHeight: 28 },
    month: { color: t.text, fontSize: 17, fontWeight: '800' },
    week: { flexDirection: 'row', gap: 4 },
    weekday: { flex: 1, textAlign: 'center', color: t.textDim, fontSize: 12, fontWeight: '700' },
    day: {
      flex: 1,
      minWidth: 0,
      minHeight: 50,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
      borderRadius: t.r.sm,
      borderWidth: t.edge(1.5),
      borderColor: 'transparent',
      backgroundColor: t.surface,
    },
    dayCompact: { minHeight: 38 },
    num: { color: t.text, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
    today: { color: t.onAccent, backgroundColor: t.accent, minWidth: 24, textAlign: 'center', borderRadius: t.round(12), overflow: 'hidden' },
    dots: { flexDirection: 'row', gap: 3, height: 7, alignItems: 'center' },
    dot: { width: 6, height: 6, borderRadius: t.round(3) },
  });
