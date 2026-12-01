// Hibrit seçiciler: hazır çipler + elle giriş (ikisi anında eşleşir). Her platformda aynı çalışır.
// Saat 00:00–23:59 · süre dakika/saat · tarih açılır takvim (date-popup.tsx).

import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { addDays, formatLongDate } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { countdownLabel } from '@/lib/order';
import { composeTime, MAX_MINUTES, minuteLabel, onlyDigits, parseMinutes, pastedTime } from '@/shared/time-input';
import { customMinutes, rememberMinutes, useSettings } from '@/store/settings-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import { DatePopup } from './date-popup';
import { CalendarIcon } from './icons';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = ['00', '15', '30', '45'];
const pad = (n: number) => String(n).padStart(2, '0');

/** "Görevi yapacağım saat": elle saat/dakika + 24 saatin tamamı çip olarak. */
export function TimePicker({ value, onChange }: { value?: string; onChange: (v?: string) => void }) {
  const styles = useStyles(makeStyles);
  const [h, m] = value ? value.split(':') : [undefined, undefined];

  return (
    <View style={{ gap: S.sm }}>
      <View style={styles.row}>
        <TimeInput value={value} onChange={onChange} />
        <View style={{ flex: 1 }} />
        {value ? (
          <Pressable
            hitSlop={8}
            accessibilityRole="button"
            onPress={() => {
              haptic.tap();
              onChange(undefined);
            }}>
            <Text style={styles.clear}>Kaldır</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.hours}>
        {HOURS.map((hour) => (
          <HourChip key={hour} label={pad(hour)} active={h === pad(hour)} onPress={() => onChange(`${pad(hour)}:${m ?? '00'}`)} />
        ))}
      </View>
      {value ? (
        <View style={styles.chips}>
          {MINUTES.map((min) => (
            <Chip key={min} label={`:${min}`} active={m === min} onPress={() => onChange(`${h}:${min}`)} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Elle saat girişi; geçerli olur olmaz dışarı bildirir, geçersizken kırmızı kalır ve değeri değiştirmez. */
export function TimeInput({ value, onChange, label = 'Saat' }: { value?: string; onChange: (v?: string) => void; label?: string }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  // Taslak yalnızca kendi bildirdiği değer geçerliyken görünür; çip ya da form değeri değiştirince kutu ona uyar.
  const [typed, setDraft] = useState<{ h: string; m: string; as?: string } | null>(null);
  const draft = typed && typed.as === value ? typed : null;
  const [vh = '', vm = ''] = value ? value.split(':') : [];
  const h = draft?.h ?? vh;
  const m = draft?.m ?? vm;
  const bad = draft !== null && composeTime(draft.h, draft.m) === undefined;

  const edit = (nh: string, nm: string) => {
    const next = composeTime(nh, nm);
    setDraft({ h: nh, m: nm, as: next === undefined ? value : (next ?? undefined) });
    if (next !== undefined) onChange(next ?? undefined);
  };
  const hour = (text: string) => {
    const whole = pastedTime(text);
    if (whole) {
      setDraft(null);
      onChange(whole);
    } else edit(onlyDigits(text, 2), m);
  };
  // Odak çıkınca yazım düzelir ("9" → "09"); geçersiz yazı son geçerli değere döner.
  const settle = () => setDraft(null);

  return (
    <View style={styles.time}>
      <TextInput
        value={h}
        onChangeText={hour}
        onBlur={settle}
        selectTextOnFocus
        placeholder="--"
        placeholderTextColor={t.textFaint}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={5}
        accessibilityLabel={`${label}, saat (0–23)`}
        style={[styles.num, bad && styles.bad]}
      />
      <Text style={styles.colon}>:</Text>
      <TextInput
        value={m}
        onChangeText={(x) => edit(h, onlyDigits(x, 2))}
        onBlur={settle}
        selectTextOnFocus
        placeholder="--"
        placeholderTextColor={t.textFaint}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={2}
        accessibilityLabel={`${label}, dakika (0–59)`}
        style={[styles.num, bad && styles.bad]}
      />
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

function HourChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.hourCell}>
      <Pressable
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        accessibilityRole="button"
        aria-selected={active}
        accessibilityLabel={`Saat ${label}`}
        style={[styles.hour, active && styles.chipActive]}>
        <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
      </Pressable>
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
    hours: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -2 },
    hourCell: { width: '12.5%', padding: 2 },
    hour: {
      minHeight: 38,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: t.r.sm,
      borderWidth: t.edge(1),
      borderColor: t.border,
      backgroundColor: t.surface,
    },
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
