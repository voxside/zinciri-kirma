// Seçiciler: saat kaydırmalı tekerlek (Saat:Dakika) · süre dakika/saat çip + elle giriş · tarih açılır takvim
// (date-popup.tsx). Her platformda aynı çalışır.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { addDays, formatLongDate } from '@/lib/date';
import { getCurrentAppTime } from '@/lib/app-time';
import { haptic } from '@/lib/haptics';
import { countdownLabel } from '@/lib/order';
import { MAX_MINUTES, minuteLabel, onlyDigits, parseMinutes } from '@/shared/time-input';
import { customMinutes, rememberMinutes, useSettings } from '@/store/settings-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import { DatePopup } from './date-popup';
import { CalendarIcon, PlusIcon } from './icons';
import { TimeWheel } from './onboard-ui';

const pad = (n: number) => String(n).padStart(2, '0');

/** Saat eklenince tekerlek bir sonraki tam saatten başlar */
const nextHour = () => `${pad((getCurrentAppTime().getHours() + 1) % 24)}:00`;

/**
 * "Görevi yapacağım saat": kaydırmalı Saat:Dakika tekerleği (5 dakikalık adım). Saat yoksa tek düğme; "Kaldır" saati
 * siler.
 */
export function TimePicker({ value, onChange }: { value?: string; onChange: (v?: string) => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  if (!value)
    return (
      <Pressable
        onPress={() => {
          haptic.tap();
          onChange(nextHour());
        }}
        accessibilityRole="button"
        accessibilityLabel="Saat ekle"
        style={({ pressed }) => [styles.addTime, pressed && { opacity: 0.7 }]}>
        <PlusIcon size={16} color={t.primary} />
        <Text style={styles.addTimeText}>Saat ekle</Text>
      </Pressable>
    );
  return (
    <View style={styles.wheelBox}>
      <TimeWheel compact value={value} onChange={onChange} />
      <Pressable
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Saati kaldır"
        onPress={() => {
          haptic.tap();
          onChange(undefined);
        }}
        style={styles.clearBtn}>
        <Text style={styles.clear}>Kaldır</Text>
      </Pressable>
    </View>
  );
}

/** Süre: hazır çipler + elle dakika. Son elle yazılan süre de çip olarak hazır bekler. */
export function DurationPicker({
  value,
  onChange,
  presets,
  max = MAX_MINUTES,
  label = 'Süre',
}: {
  value?: number;
  onChange: (v?: number) => void;
  presets: readonly number[];
  max?: number;
  label?: string;
}) {
  const styles = useStyles(makeStyles);
  const last = useSettings((s) => customMinutes(s.entries));
  const list = last && last <= max && !presets.includes(last) ? [...presets, last] : presets;
  return (
    <View style={{ gap: S.sm }}>
      <View style={styles.chips}>
        {list.map((n) => (
          <Chip key={n} label={minuteLabel(n)} active={value === n} onPress={() => onChange(value === n ? undefined : n)} />
        ))}
      </View>
      <MinuteInput
        value={value}
        onChange={onChange}
        max={max}
        label={label}
        onDone={(n) => {
          if (!presets.includes(n)) rememberMinutes(n);
        }}
      />
    </View>
  );
}

/** Elle dakika girişi. `onDone`: odak çıkınca, geçerli değerle. */
export function MinuteInput({
  value,
  onChange,
  onDone,
  max = MAX_MINUTES,
  label = 'Süre',
  unit = 'dk',
}: {
  value?: number;
  onChange: (v?: number) => void;
  onDone?: (v: number) => void;
  max?: number;
  label?: string;
  /** Boşsa birimsiz sayı */
  unit?: string;
}) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const [typed, setDraft] = useState<{ text: string; as?: number } | null>(null);
  const draft = typed && typed.as === value ? typed.text : null;
  const text = draft ?? (value ? String(value) : '');
  const bad = draft !== null && parseMinutes(draft, max) === undefined;
  return (
    <View style={styles.time}>
      <TextInput
        value={text}
        onChangeText={(x) => {
          const clean = onlyDigits(x, 4);
          const n = parseMinutes(clean, max);
          setDraft({ text: clean, as: n === undefined ? value : (n ?? undefined) });
          if (n !== undefined) onChange(n ?? undefined);
        }}
        onBlur={() => {
          setDraft(null);
          if (value && draft !== null) onDone?.(value);
        }}
        selectTextOnFocus
        placeholder="--"
        placeholderTextColor={t.textFaint}
        keyboardType="number-pad"
        inputMode="numeric"
        accessibilityLabel={unit ? `${label}, dakika olarak yaz` : `${label}, yaz`}
        style={[styles.num, styles.wide, bad && styles.bad]}
      />
      {unit ? <Text style={styles.unit}>{unit}</Text> : null}
      {unit && value && value >= 60 ? <Text style={styles.unit}>= {minuteLabel(value)}</Text> : null}
    </View>
  );
}

const DATE_PRESETS: { label: string; days: number }[] = [
  { label: 'Bugün', days: 0 },
  { label: 'Yarın', days: 1 },
  { label: '3 gün', days: 3 },
  { label: '1 hafta', days: 7 },
  { label: '2 hafta', days: 14 },
  { label: '1 ay', days: 30 },
];

/** Tarih: dokununca açılır takvim; hızlı çipler ve gün gün ileri/geri de durur. */
export function DatePicker({
  value,
  onChange,
  today,
  allowClear,
  label = 'Tarih',
}: {
  value?: string;
  onChange: (v?: string) => void;
  today: string;
  allowClear?: boolean;
  label?: string;
}) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: S.sm }}>
      <View style={styles.row}>
        <Pressable
          hitSlop={8}
          disabled={!value}
          onPress={() => value && onChange(addDays(value, -1))}
          style={styles.step}
          accessibilityRole="button"
          accessibilityLabel="Bir gün geri">
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            haptic.tap();
            setOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value ? formatLongDate(value) : 'seçilmedi'}, takvimi aç`}
          style={({ pressed }) => [styles.dateBtn, pressed && { opacity: 0.75 }]}>
          <CalendarIcon size={18} color={t.primary} />
          <View style={{ flexShrink: 1 }}>
            <Text style={[styles.dateText, !value && { color: t.textDim }]} numberOfLines={1}>
              {value ? formatLongDate(value) : 'Takvimden seç'}
            </Text>
            {value ? <Text style={styles.countdown}>{countdownLabel(today, value)}</Text> : null}
          </View>
        </Pressable>
        <Pressable
          hitSlop={8}
          onPress={() => onChange(addDays(value ?? today, value ? 1 : 0))}
          style={styles.step}
          accessibilityRole="button"
          accessibilityLabel="Bir gün ileri">
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>
      <View style={styles.chips}>
        {DATE_PRESETS.map((p) => {
          const d = addDays(today, p.days);
          return <Chip key={p.label} label={p.label} active={value === d} onPress={() => onChange(d)} />;
        })}
        {allowClear && value ? <Chip label="Temizle" onPress={() => onChange(undefined)} /> : null}
      </View>
      {open ? (
        <DatePopup
          title={label}
          value={value}
          today={today}
          allowClear={allowClear}
          onPick={(d) => {
            onChange(d);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="button"
      aria-selected={!!active}
      style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: S.md },
    clear: { color: t.accentText, fontWeight: '700', fontSize: 13 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    wheelBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.lg, paddingVertical: S.xs, borderRadius: t.r.lg, backgroundColor: t.well },
    clearBtn: { paddingHorizontal: S.sm, paddingVertical: S.sm },
    addTime: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: S.sm,
      minHeight: 44,
      paddingHorizontal: S.lg,
      borderRadius: t.r.pill,
      backgroundColor: t.primarySoft,
    },
    addTimeText: { color: t.primary, fontWeight: '800', fontSize: 15 },
    chip: {
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: t.r.pill,
      borderWidth: t.edge(1),
      borderColor: t.border,
      backgroundColor: t.surface,
      ...t.panel(),
    },
    chipActive: { borderColor: t.primary, backgroundColor: t.primarySoft },
    chipText: { color: t.textDim, fontWeight: '700', fontSize: 13, fontVariant: ['tabular-nums'] },
    chipTextActive: { color: t.text },
    time: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    num: {
      width: 58,
      minHeight: 46,
      textAlign: 'center',
      backgroundColor: t.surface,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      color: t.text,
      fontSize: 18,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
      ...t.sunken(),
    },
    wide: { width: 84 },
    bad: { borderColor: t.danger },
    colon: { color: t.text, fontSize: 20, fontWeight: '800' },
    unit: { color: t.textDim, fontSize: 14, fontWeight: '700' },
    step: {
      width: 44,
      height: 44,
      borderRadius: t.round(22),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      ...t.panel(),
    },
    stepText: { color: t.text, fontSize: 20, fontWeight: '700' },
    dateBtn: {
      flex: 1,
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: S.sm,
      paddingHorizontal: S.sm,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      backgroundColor: t.surface,
      ...t.panel(),
    },
    dateText: { color: t.text, fontSize: 16, fontWeight: '800' },
    countdown: { color: t.accentText, fontSize: 12, fontWeight: '700', marginTop: 2 },
  });
