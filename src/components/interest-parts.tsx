// İlgi alanı kartlarının ortak parçaları: haftalık bar, haftalık zincir, hızlı süre ve kronometre.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { S, type Theme } from '@/constants/theme';
import { useTimerSeconds } from '@/hooks/use-interests';
import { haptic } from '@/lib/haptics';
import { formatMinutes, MAX_SESSION_MIN, weekLinks, type WeekProgress, type WeekState } from '@/shared/interests';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { Interest } from '@/types/models';
import { ProgressBar } from './progress-bar';

/** Mühür her temada turkuazdır; risk turuncu/vurgu rengidir. */
export const sealColor = (t: Theme) => t.cat.todo;

export function weekSummary(w: WeekProgress): string {
  switch (w.state) {
    case 'sealed':
      return 'Haftanın halkası mühürlendi';
    case 'none':
      return 'Haftalık hedef yok';
    default:
      return `Kalan: ${formatMinutes(w.remaining)}`;
  }
}

export function WeekBar({ interest, week }: { interest: Interest; week: WeekProgress }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const color = week.state === 'sealed' ? sealColor(t) : week.risky ? t.accent : t.primary;
  if (week.state === 'none') return <Text style={styles.meta}>Bu hafta {formatMinutes(week.minutes)} · haftalık hedef yok</Text>;
  return (
    <View style={{ gap: 6 }}>
      <ProgressBar value={week.progress} color={color} label={`${interest.name} haftalık ilerleme`} height={12} />
      <View style={styles.between}>
        <Text style={styles.meta}>
          {formatMinutes(week.minutes)} / {formatMinutes(week.target)}
        </Text>
        <Text style={[styles.meta, week.state === 'sealed' && { color: sealColor(t) }, week.risky && styles.risk]}>
          {week.risky ? `Riskli · ${weekSummary(week)}` : weekSummary(week)}
        </Text>
      </View>
    </View>
  );
}

const LABEL: Record<WeekState, string> = {
  open: 'sürüyor',
  sealed: 'mühürlü',
  broken: 'kırık',
  grace: 'hazırlık haftası',
  none: 'hedef yok',
};

/** Son haftaların halkaları (eskiden yeniye). */
export function WeekChain({ interest, count = 8 }: { interest: Interest; count?: number }) {
  const t = useTheme();
  const sessions = useAppStore((s) => s.interestSessions);
  const today = useAppStore((s) => s.today);
  const links = weekLinks(interest, sessions, today, count);
  const w = 30;
  const sealed = links.filter((l) => l.state === 'sealed').length;
  return (
    <View
      accessible
      accessibilityLabel={`Son ${count} hafta: ${sealed} mühürlü, ${links.filter((l) => l.state === 'broken').length} kırık. Bu hafta ${LABEL[links[count - 1].state]}.`}>
      <Svg width="100%" height={26} viewBox={`0 0 ${count * w} 26`} preserveAspectRatio="xMinYMid meet">
        {links.map((l, i) => {
          const x = i * w + 2;
          const color =
            l.state === 'sealed'
              ? sealColor(t)
              : l.state === 'broken'
                ? t.danger
                : l.state === 'open'
                  ? l.risky
                    ? t.accent
                    : t.primary
                  : t.border;
          return (
            <Rect
              key={l.week}
              x={x}
              y={5}
              width={w}
              height={16}
              rx={8}
              fill={l.state === 'sealed' ? color : 'none'}
              fillOpacity={0.22}
              stroke={color}
              strokeWidth={l.state === 'sealed' ? 3.5 : 2.5}
              strokeDasharray={l.state === 'broken' ? '9 6' : l.state === 'open' || l.state === 'grace' ? '4 4' : undefined}
              strokeOpacity={l.state === 'none' ? 0.5 : 1}
            />
          );
        })}
        {links.map((l, i) =>
          l.state === 'sealed' ? (
            <Path
              key={l.week}
              d={`M ${i * w + 12} 13 l 4 4 l 7 -8`}
              stroke={sealColor(t)}
              strokeWidth={2.5}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null,
        )}
      </Svg>
    </View>
  );
}

const clock = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
};

/** +15 / +30 dk, elle süre ve kronometre. */
export function TimeButtons({ interest, compact }: { interest: Interest; compact?: boolean }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const log = useAppStore((s) => s.logInterestMinutes);
  const start = useAppStore((s) => s.startInterestTimer);
  const stop = useAppStore((s) => s.stopInterestTimer);
  const seconds = useTimerSeconds(interest.id);
  const [manual, setManual] = useState(false);
  const [text, setText] = useState('');
  const minutes = Number(text);
  const valid = Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_SESSION_MIN;

  const add = (min: number) => {
    haptic.complete();
    log(interest.id, min);
  };

  if (seconds !== null) {
    return (
      <View style={styles.buttons}>
        <Text style={styles.clock} accessibilityLabel={`Kronometre ${clock(seconds)}`}>
          {clock(seconds)}
        </Text>
        <Btn
          label={seconds < 60 ? 'Durdur' : 'Durdur ve kaydet'}
          primary
          onPress={() => {
            haptic.complete();
            stop(true);
          }}
        />
        <Btn label="Vazgeç" onPress={() => stop(false)} />
      </View>
    );
  }

  return (
    <View style={{ gap: S.sm }}>
      <View style={styles.buttons}>
        <Btn label="+15 dk" hint={`${interest.name} için 15 dakika ekle`} onPress={() => add(15)} />
        <Btn label="+30 dk" hint={`${interest.name} için 30 dakika ekle`} onPress={() => add(30)} />
        {compact ? null : <Btn label="Süre gir" active={manual} onPress={() => setManual((v) => !v)} />}
        <Btn
          label="Başlat"
          hint={`${interest.name} için kronometre başlat`}
          primary
          onPress={() => {
            haptic.tap();
            start(interest.id);
          }}
        />
      </View>
      {manual && !compact ? (
        <View style={styles.buttons}>
          <TextInput
            value={text}
            onChangeText={(v) => setText(v.replace(/\D/g, '').slice(0, 3))}
            keyboardType="number-pad"
            inputMode="numeric"
            autoFocus
            placeholder="Dakika"
            placeholderTextColor={t.textFaint}
            accessibilityLabel="Eklenecek dakika"
            style={styles.input}
          />
          <Btn
            label="Ekle"
            primary
            disabled={!valid}
            onPress={() => {
              add(minutes);
              setText('');
              setManual(false);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

export function Btn({
  label,
  hint,
  onPress,
  primary,
  active,
  disabled,
}: {
  label: string;
  hint?: string;
  onPress: () => void;
  primary?: boolean;
  active?: boolean;
  disabled?: boolean;
}) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={hint ?? label}
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.btn, primary && styles.btnPrimary, active && { borderColor: t.primary }, disabled && { opacity: 0.45 }]}>
      <Text style={[styles.btnText, primary && styles.btnPrimaryText]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    between: { flexDirection: 'row', justifyContent: 'space-between', gap: S.sm },
    meta: { color: t.textDim, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
    risk: { color: t.text, backgroundColor: t.accent + '33', paddingHorizontal: 8, borderRadius: t.r.pill, overflow: 'hidden' },
    buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm },
    clock: { color: t.text, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'], minWidth: 84 },
    btn: {
      minHeight: 44,
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: S.sm,
      borderRadius: t.r.md,
      backgroundColor: t.surface2,
      borderWidth: t.edge(1.5),
      borderColor: 'transparent',
    },
    btnPrimary: { backgroundColor: t.accent },
    btnText: { color: t.text, fontSize: 14, fontWeight: '800' },
    btnPrimaryText: { color: t.onAccent },
    input: {
      flexGrow: 1,
      minWidth: 100,
      minHeight: 44,
      backgroundColor: t.bg,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      color: t.text,
      fontSize: 16,
      fontWeight: '700',
      paddingHorizontal: S.md,
    },
  });
