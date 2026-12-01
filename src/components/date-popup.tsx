// Açılır takvim: güne dokun, seçilsin. Başlığa dokununca ay/yıl ızgarası açılır; Bugün ve Yarın kısayolları altta.

import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { addDays } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { monthOf } from '@/shared/calendar';
import { monthAt } from '@/shared/time-input';
import { useStyles, useTheme } from '@/theme/theme-context';
import { MonthGrid } from './month-grid';
import { SheetHeader } from './sheet-ui';

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

export function DatePopup({
  title,
  value,
  today,
  allowClear,
  onPick,
  onClose,
}: {
  title: string;
  value?: string;
  today: string;
  allowClear?: boolean;
  onPick: (day?: string) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const [month, setMonth] = useState(monthOf(value ?? today));
  const [jump, setJump] = useState(false);
  const year = Number(month.slice(0, 4));
  const current = Number(month.slice(5, 7));
  const tomorrow = addDays(today, 1);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.fill}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat" />
        <View style={styles.card}>
          <SheetHeader title={title} onClose={onClose} />

          <View style={styles.row}>
            <Step label="Önceki yıl" text="«" onPress={() => setMonth(monthAt(year - 1, current))} />
            <Pressable
              onPress={() => {
                haptic.tap();
                setJump((v) => !v);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${year}, ay seç`}
              aria-expanded={jump}
              style={[styles.year, jump && { borderColor: t.primary }]}>
              <Text style={styles.yearText}>
                {year} · {jump ? 'güne dön' : 'ay seç'}
              </Text>
            </Pressable>
            <Step label="Sonraki yıl" text="»" onPress={() => setMonth(monthAt(year + 1, current))} />
          </View>

          {jump ? (
            <View style={styles.months}>
              {MONTHS.map((name, i) => {
                const on = current === i + 1;
                return (
                  <View key={name} style={styles.monthCell}>
                    <Pressable
                      onPress={() => {
                        haptic.tap();
                        setMonth(monthAt(year, i + 1));
                        setJump(false);
                      }}
                      accessibilityRole="button"
                      aria-selected={on}
                      style={[styles.month, on && styles.on]}>
                      <Text style={styles.monthText}>{name}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ) : (
            <MonthGrid compact month={month} onMonthChange={setMonth} today={today} selected={value} onPress={onPick} look={(d) => (d === value ? { fill: t.primarySoft, ring: t.primary, label: 'seçili' } : undefined)} />
          )}

          <View style={styles.row}>
            <Quick label="Bugün" on={value === today} onPress={() => onPick(today)} />
            <Quick label="Yarın" on={value === tomorrow} onPress={() => onPick(tomorrow)} />
            {allowClear && value ? <Quick label="Temizle" on={false} onPress={() => onPick(undefined)} /> : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Step({ label, text, onPress }: { label: string; text: string; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.step}>
      <Text style={styles.stepText}>{text}</Text>
    </Pressable>
  );
}

function Quick({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="button"
      aria-selected={on}
      style={({ pressed }) => [styles.quick, on && styles.on, pressed && { opacity: 0.75 }]}>
      <Text style={styles.quickText}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    fill: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: S.lg },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: t.backdrop },
    card: {
      width: '100%',
      maxWidth: 380,
      gap: S.md,
      padding: S.lg,
      borderRadius: t.r.lg,
      borderWidth: t.edge(1),
      borderColor: t.border,
      backgroundColor: t.sheetBg,
      ...t.sheet(),
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: t.round(22), backgroundColor: t.surface2 },
    stepText: { color: t.text, fontSize: 20, fontWeight: '700', lineHeight: 24 },
    year: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: t.r.pill, borderWidth: t.edge(1), borderColor: t.border, backgroundColor: t.surface },
    yearText: { color: t.text, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
    months: { flexDirection: 'row', flexWrap: 'wrap', margin: -3 },
    monthCell: { width: `${100 / 3}%`, padding: 3 },
    month: { minHeight: 56, alignItems: 'center', justifyContent: 'center', borderRadius: t.r.sm, borderWidth: t.edge(1), borderColor: t.border, backgroundColor: t.surface },
    monthText: { color: t.text, fontSize: 15, fontWeight: '700' },
    on: { borderColor: t.primary, backgroundColor: t.primarySoft },
    quick: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: t.r.pill, borderWidth: t.edge(1), borderColor: t.border, backgroundColor: t.surface },
    quickText: { color: t.text, fontSize: 15, fontWeight: '800' },
  });
