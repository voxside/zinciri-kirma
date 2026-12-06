// Tekrar seçimi: Her gün · Sadece hafta içi (Pzt–Cum) · Takvimden seç (mini takvimde gün gün) ve izin verilen listelerde
// Tek sefer. Eski kuralın başka bir seçimi (3 günde bir, ayın günleri…) düzenlerken ayrı çip olarak korunur.
// Seçenek kuralları: src/shared/repeat-options.ts

import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { type RepeatValue, repeatLabel, repeatProblem, ruleRepeat } from '@/lib/repeat';
import { monthOf } from '@/shared/calendar';
import { ruleDueOn } from '@/shared/day-plan';
import { applyChoice, CHOICE_LABEL, choiceOf, choicesFor } from '@/shared/repeat-options';
import { useStyles, useTheme } from '@/theme/theme-context';
import { MonthGrid } from './month-grid';
import { Chip } from './pickers';

const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

/** Eski kuralın kısa adı ("3 günde bir", "Pzt, Çar", "Ayın 1, 15. günü") */
const labelOf = (v: RepeatValue) => {
  const r = ruleRepeat(v);
  return r ? repeatLabel({ intervalDays: r.intervalDays, schedule: r.schedule ?? undefined }) : null;
};

export function RepeatPanel({
  value,
  onChange,
  today,
  allowOnce = false,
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
  // Düzenlenen eski kuralın üç seçeneğe uymayan hali: ilk açılıştaki değeriyle ayrı çipte kalır.
  const [legacy] = useState(() => (choiceOf(value) === 'other' ? value : null));
  const legacyLabel = legacy ? labelOf(legacy) : null;
  const preview = useMemo(() => {
    const r = ruleRepeat(value);
    return r ? { id: '', active: true, anchorDate: anchor ?? today, ...r } : null;
  }, [value, anchor, today]);
  const problem = allowOnce || value.mode !== 'once' ? repeatProblem(value) : 'Tekrar seç.';
  const choice = choiceOf(value);
  const dates = value.mode === 'dates';

  return (
    <View style={{ gap: S.md }}>
      <View style={styles.chips}>
        {choicesFor(allowOnce).map((c) => (
          <Chip key={c} label={CHOICE_LABEL[c]} active={choice === c} onPress={() => onChange(applyChoice(value, c))} />
        ))}
        {legacy && legacyLabel ? <Chip label={legacyLabel} active={choice === 'other'} onPress={() => onChange(legacy)} /> : null}
      </View>

      {choice === 'daily' || choice === 'weekdays' ? (
        <Text style={styles.hint}>
          {choice === 'daily' ? 'Her gün kendiliğinden gelir.' : 'Pazartesiden cumaya her gün gelir, hafta sonu boş kalır.'} Kaçan gün devretmez.
        </Text>
      ) : null}

      {dates || choice === 'other' ? (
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
          <Text style={styles.hint}>{dates ? 'Günlere dokunarak seç. Yapılmayan gün ertesi güne devreder.' : 'Kaçan gün devretmez.'}</Text>
        </View>
      ) : null}
      {problem ? <Text style={styles.problem}>{problem}</Text> : null}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    calendar: { gap: S.sm, padding: S.sm, borderRadius: t.r.md, backgroundColor: t.well },
    hint: { color: t.textDim, fontSize: 13, lineHeight: 17 },
    problem: { color: t.danger, fontSize: 13, fontWeight: '700' },
  });
