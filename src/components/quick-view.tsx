// Hızlı görünüm: kestirmeden açılan sade durum ekranı. Sahne, tuval, WebGL ve animasyon yok; saat ekranı kadar dar alanda da çalışır.

import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { S, type Theme } from '@/constants/theme';
import { useToday } from '@/hooks/use-day';
import { useGame } from '@/hooks/use-game';
import { useSimulated } from '@/lib/app-time';
import { formatLongDate } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { rankNextTasks } from '@/lib/order';
import { useSyncStatus } from '@/lib/sync';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import { CheckIcon } from './icons';

const SHOW = 8;

export function QuickView({ onFull }: { onFull: () => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { today, todayTasks, progress, streak } = useToday();
  const game = useGame();
  const rules = useAppStore((s) => s.rules);
  const toggle = useAppStore((s) => s.toggleTask);
  const status = useSyncStatus((s) => s.status);
  const simulated = useSimulated();
  const next = rankNextTasks(todayTasks, rules, new Date());
  const done = todayTasks.filter((x) => x.status === 'done').length;
  const percent = Math.round(progress.displayProgress * 100);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + S.md, paddingBottom: insets.bottom + S.lg }]}>
      <Text style={styles.date}>{formatLongDate(today)}</Text>
      {simulated ? <Text style={styles.warn}>Simülasyon açık: burada yapılan buluta gitmez.</Text> : null}
      {status === 'signed_out' ? <Text style={styles.warn}>Giriş yapmadın; görevleri işaretlemek için hesabına giriş yap.</Text> : null}

      <View style={styles.stats}>
        <Stat label="Seri" value={String(streak)} />
        <Stat label="Seviye" value={String(game.level)} />
        <Stat label="Halka" value={game.coins.toLocaleString('tr-TR')} />
        <Stat label="Zincir" value={game.chain === 'kirik' ? 'Kırık' : progress.isFull ? 'Tamam' : 'Sağlam'} bad={game.chain === 'kirik'} />
      </View>

      <View accessibilityRole="progressbar" accessibilityLabel={`Bugün %${percent}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} style={styles.track}>
        <View style={[styles.fill, { width: `${percent}%` }]} />
        <Text style={styles.percent}>
          %{percent} · {done} bitti, {next.length} kaldı
        </Text>
      </View>

      {next.slice(0, SHOW).map((x) => (
        <Pressable
          key={x.id}
          onPress={() => {
            toggle(x.id);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${x.title}: tamamla`}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
          <View style={styles.check}>
            <CheckIcon size={16} color={t.onAccent} />
          </View>
          <View style={styles.fillText}>
            <Text style={styles.title} numberOfLines={2}>
              {x.title}
            </Text>
            {x.dueTime ? <Text style={styles.meta}>{x.dueTime}</Text> : null}
          </View>
        </Pressable>
      ))}
      {next.length > SHOW ? <Text style={styles.meta}>+{next.length - SHOW} görev daha</Text> : null}
      {next.length === 0 ? <Text style={styles.empty}>{todayTasks.length ? 'Hepsi bitti' : 'Bugün için görev yok'}</Text> : null}

      <Pressable
        onPress={() => {
          haptic.tap();
          onFull();
        }}
        accessibilityRole="button"
        style={({ pressed }) => [styles.full, pressed && { opacity: 0.7 }]}>
        <Text style={styles.fullText}>Tam görünüm</Text>
      </Pressable>
    </ScrollView>
  );
}

function Stat({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={[styles.value, bad && { color: t.danger }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.bg },
    content: { gap: S.sm, paddingHorizontal: S.md, width: '100%', maxWidth: 520, alignSelf: 'center' },
    date: { color: t.text, fontSize: 17, fontWeight: '800' },
    warn: { color: t.accentText, fontSize: 13, lineHeight: 18, fontWeight: '700' },
    stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    stat: { flexGrow: 1, flexBasis: 70, alignItems: 'center', paddingVertical: S.sm, borderRadius: t.r.md, borderWidth: t.edge(1), borderColor: t.border, backgroundColor: t.surface },
    value: { color: t.text, ...t.type.num, fontSize: 19 },
    label: { color: t.textDim, fontSize: 12, fontWeight: '700' },
    track: { minHeight: 30, justifyContent: 'center', borderRadius: t.r.pill, borderWidth: t.edge(1), borderColor: t.border, backgroundColor: t.surface2, overflow: 'hidden' },
    fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: t.primary, opacity: 0.45 },
    percent: { color: t.text, fontSize: 13, fontWeight: '800', textAlign: 'center' },
    row: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 52, padding: S.sm, borderRadius: t.r.md, borderWidth: t.edge(1), borderColor: t.border, backgroundColor: t.surface },
    check: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: t.round(18), backgroundColor: t.accent },
    fillText: { flex: 1, minWidth: 0 },
    title: { color: t.text, fontSize: 15, fontWeight: '700', lineHeight: 20 },
    meta: { color: t.textDim, fontSize: 13, fontWeight: '600' },
    empty: { color: t.text, fontSize: 16, fontWeight: '800', textAlign: 'center', paddingVertical: S.lg },
    full: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: t.r.pill, borderWidth: t.edge(1), borderColor: t.border, backgroundColor: t.surface2, marginTop: S.sm },
    fullText: { color: t.text, fontSize: 15, fontWeight: '800' },
  });
