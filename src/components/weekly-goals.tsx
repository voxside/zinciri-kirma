// "Yapılacaklar" içindeki haftalık hedef kartları. Görev değildir: günlük halkaya puan vermez, günü kırmaz.

import { StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { useInterestWeeks } from '@/hooks/use-interests';
import { daysLeftInWeek, formatMinutes } from '@/shared/interests';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import { sealColor, TimeButtons } from './interest-parts';
import { ProgressBar } from './progress-bar';
import { SectionTitle } from './ui';

export function WeeklyGoals() {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const today = useAppStore((s) => s.today);
  const all = useInterestWeeks();
  const open = all
    .filter((x) => x.week.state === 'open')
    .sort((a, b) => Number(b.week.risky) - Number(a.week.risky) || a.week.progress - b.week.progress);
  const sealed = all.filter((x) => x.week.state === 'sealed');
  if (open.length + sealed.length === 0) return null;
  const left = daysLeftInWeek(today);

  return (
    <>
      <SectionTitle right={<Text style={styles.left}>{left === 1 ? 'Son gün' : `${left} gün var`}</Text>}>
        Haftalık hedefler
      </SectionTitle>
      <View style={styles.list}>
        {open.map(({ interest, week }) => (
          <View key={interest.id} style={[styles.card, week.risky && { borderColor: t.accent, borderLeftColor: t.accent }]}>
            <Text style={styles.kicker}>{week.risky ? 'Hafta bitiyor, hedef riskte' : 'Haftalık hedef dolana kadar'}</Text>
            <Text style={styles.title}>
              {interest.name} — Kalan: {formatMinutes(week.remaining)}
            </Text>
            <ProgressBar
              value={week.progress}
              color={week.risky ? t.accent : t.primary}
              label={`${interest.name} haftalık ilerleme`}
              height={8}
            />
            <TimeButtons interest={interest} compact />
          </View>
        ))}
        {sealed.map(({ interest, week }) => (
          <View key={interest.id} style={[styles.card, styles.sealed]}>
            <Text style={styles.title}>{interest.name}</Text>
            <Text style={[styles.kicker, { color: sealColor(t) }]}>Bu hafta mühürlendi · {formatMinutes(week.minutes)}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    left: { color: t.textDim, fontSize: 13, fontWeight: '700' },
    list: { gap: S.sm },
    card: {
      gap: S.sm,
      padding: S.md,
      borderRadius: t.r.md,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      borderLeftWidth: t.edge(4),
      borderLeftColor: t.primary,
      ...t.panel(),
    },
    sealed: { borderLeftColor: t.cat.todo, gap: 2 },
    kicker: { color: t.textDim, fontSize: 12, fontWeight: '700' },
    title: { color: t.text, fontSize: 15, fontWeight: '800', lineHeight: 20 },
  });
