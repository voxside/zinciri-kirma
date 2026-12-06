import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme, themeModeAt } from '@/constants/theme';
import { useAppNow, useTimeStore } from '@/lib/app-time';
import { dayKey, formatLongDate, formatTime } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { BackupFullError, returnToRealTime, setClock, shiftTime, TIME_STEPS, undoTestReset } from '@/lib/time-travel';
import { resetMarks } from '@/shared/settings';
import { useSettings } from '@/store/settings-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import { enterCreative, exitCreative, useCreativeOn } from '@/lib/creative';
import { useGame } from '@/hooks/use-game';
import { useLoadout } from '@/hooks/use-market';
import { CreativePanel } from './creative-panel';
import { TimeWheel } from './onboard-ui';
import { SheetHeader, sheetTop } from './sheet-ui';

/**
 * Geliştirici Zaman Simülatörü. Açıkken sol altta bir saat düğmesi görünür;
 * simülasyon sürerken düğme turuncu yanar ve simüle edilen saati gösterir.
 */
export function TimePanel() {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const enabled = useTimeStore((s) => s.panelEnabled);
  const offset = useTimeStore((s) => s.offsetMs);
  const now = new Date(useAppNow());
  const [open, setOpen] = useState(false);
  /** Yedek yazılamadığı için başlamayan testin uyarısı */
  const [full, setFull] = useState('');
  const creative = useCreativeOn();
  const game = useGame();
  const loadout = useLoadout();
  // Sahne, bugünkü gerçek halinden başlar.
  const startCreative = () =>
    void enterCreative({
      cat: game.cat,
      placed: game.placed.map((p) => p.id),
      worn: Object.fromEntries(Object.entries(loadout).map(([slot, item]) => [slot, item.id])),
      coins: Math.min(9999, game.coins),
      level: Math.min(99, game.level),
      chain: game.chain === 'kirik' ? 'kirik' : 'saglam',
      shot: 1,
    }).then((ok) => setFull(ok ? '' : new BackupFullError().message));
  const show = () => {
    setOpen(false);
    router.navigate('/');
  };
  const marked = useSettings((s) => resetMarks(s.entries).length > 0);

  const traveling = offset !== 0;
  // Test sürerken düğme gizlenemez: gerçek saate dönüş her zaman elde olsun.
  if (!enabled && !traveling && !creative) return null;
  const mode = themeModeAt(now);

  /** Yedek yazılamazsa test başlamaz; uyarı panelde görünür. */
  const guard = (fn: () => unknown): unknown => {
    try {
      const out = fn();
      setFull('');
      return out;
    } catch (e) {
      if (!(e instanceof BackupFullError)) throw e;
      setFull(e.message);
      return false;
    }
  };
  const act = (fn: () => unknown) => () => {
    haptic.tap();
    // Zincir kırıldıysa panel kapanır, ana ekranda kırılma oynar.
    if (guard(fn) === true) {
      setOpen(false);
      router.navigate('/');
    }
  };

  return (
    <>
      {/* Sol kenarda tutamak: üstteki ad ve seviye kartı, alttaki çekmece şeridi ve + düğmesiyle çakışmaz */}
      <View style={[styles.fabRow, { left: insets.left }]} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zaman test panelini aç"
          onPress={act(() => setOpen(true))}
          style={[styles.fab, (traveling || creative) && { backgroundColor: creative ? t.primary : t.accent, borderColor: creative ? t.primary : t.accent }]}>
          <Text style={[styles.fabText, (traveling || creative) && { color: creative ? t.bg : t.onAccent }]}>
            {creative ? 'Yaratıcı' : '⏱'}
            {traveling ? ` ${formatTime(now)}` : ''}
          </Text>
        </Pressable>
      </View>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={styles.flex}>
          <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Kapat" />
          <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.lg }]}>
            <SheetHeader title="Zaman Test Paneli" onClose={() => setOpen(false)} />

            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {full ? (
              <Text style={[styles.note, { color: t.danger }]} accessibilityRole="alert">
                {full}
              </Text>
            ) : null}
            {creative ? <CreativePanel onShow={show} onExit={exitCreative} /> : null}
            <View style={styles.clock}>
              <Text style={styles.time}>{formatTime(now)}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.date}>{formatLongDate(dayKey(now))}</Text>
                <Text style={[styles.mode, { color: mode === 'day' ? t.accent : t.primary }]}>
                  {mode === 'day' ? '☀️ Gündüz modu' : '🌙 Akşam modu'}
                  {traveling ? ' · simülasyon' : ' · gerçek saat'}
                </Text>
              </View>
            </View>

            <View style={styles.grid}>
              <Btn label="−1 Saat" onPress={act(() => shiftTime(TIME_STEPS.minusHour))} />
              <Btn label="+1 Saat" onPress={act(() => shiftTime(TIME_STEPS.plusHour))} />
              <Btn label="+6 Saat" onPress={act(() => shiftTime(TIME_STEPS.plus6Hours))} />
              <Btn label="+1 Gün" onPress={act(() => shiftTime(TIME_STEPS.plusDay))} />
              <Btn label="+14 Gün" onPress={act(() => shiftTime(TIME_STEPS.plusTwoWeeks))} />
            </View>
            <View style={styles.manual}>
              <Text style={styles.note}>Saati çevir</Text>
              <View style={styles.wheelBox}>
                <TimeWheel compact minuteStep={1} value={formatTime(now)} onChange={(v) => guard(() => setClock(Number(v.slice(0, 2)), Number(v.slice(3))))} />
              </View>
            </View>
            <View style={styles.grid}>
              <Btn label="☀️ Gündüzü Gör (10:00)" wide onPress={act(() => setClock(10, 0))} />
              <Btn label="🌙 Akşamı Gör (21:30)" wide onPress={act(() => setClock(21, 30))} />
            </View>
            <Btn label="Gerçek Saate Dön" primary disabled={!traveling && !creative} onPress={act(returnToRealTime)} />
            {creative ? null : <Btn label="Yaratıcı Modu Aç" onPress={act(startCreative)} />}

            {marked ? <Btn label="Test sıfırlamasını geri al" onPress={act(undoTestReset)} /> : null}

            <Text style={styles.note}>
              Görev ve gün değişiklikleri “Gerçek Saate Dön” ile geri alınır. Dikkat: test zinciri kırarsa gerçek seviyen, Halka’n ve figürlerin de
              sıfırlanır ve buluta yazılır; buradan geri alabilirsin. Yaratıcı Mod hiçbir şeyi gerçek hesaba yazmaz.
            </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

function Btn({
  label,
  onPress,
  primary,
  wide,
  disabled,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  wide?: boolean;
  disabled?: boolean;
}) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btn,
        wide && { flexBasis: '45%' },
        // Tek başına (ızgara dışı) düğme dikeyde büyümesin.
        primary && styles.btnPrimary,
        primary && { flexGrow: 0, flexBasis: 'auto' },
        disabled && { opacity: 0.4 },
        pressed && { opacity: 0.75 },
      ]}>
      <Text style={[styles.btnText, primary && styles.btnPrimaryText]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    fabRow: { position: 'absolute', top: '19%' }, // su çubuğunun (sol kenar, %27'den aşağı) üstünde kalır
    fab: {
      paddingLeft: 8,
      paddingRight: 10,
      height: 32,
      borderTopRightRadius: t.round(16),
      borderBottomRightRadius: t.round(16),
      borderLeftWidth: 0,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      ...t.panel(),
    },
    fabText: { color: t.text, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
    content: { gap: S.md, paddingBottom: S.sm },
    manual: { flexDirection: 'row', alignItems: 'center', gap: S.md },
    wheelBox: { flex: 1, alignItems: 'center', paddingVertical: S.xs, borderRadius: t.r.lg, backgroundColor: t.well },
    flex: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: t.backdrop },
    sheet: {
      backgroundColor: t.sheetBg,
      borderTopLeftRadius: t.r.xl,
      borderTopRightRadius: t.r.xl,
      borderWidth: t.edge(1),
      borderColor: t.border,
      paddingHorizontal: S.lg,
      paddingTop: S.sm,
      gap: S.md,
      maxHeight: '92%',
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
      ...t.sheet(),
    },
    handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: t.round(3), backgroundColor: t.border },
    kicker: { color: t.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
    clock: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.lg,
      padding: S.lg,
      borderRadius: t.r.lg,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      ...t.panel(),
    },
    time: { color: t.text, fontSize: 40, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -1 },
    date: { color: t.text, fontSize: 15, fontWeight: '700' },
    mode: { fontSize: 13, fontWeight: '700', marginTop: 2 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    btn: {
      flexGrow: 1,
      flexBasis: '22%',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 13,
      paddingHorizontal: 6,
      borderRadius: t.r.md,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      ...t.panel(),
    },
    btnText: { color: t.text, fontSize: 14, fontWeight: '700', textAlign: 'center' },
    btnPrimary: { backgroundColor: t.accent, borderColor: t.accent, ...t.raised(t.accentDeep) },
    btnPrimaryText: { color: t.onAccent, fontWeight: '800' },
    note: { color: t.textFaint, fontSize: 12, lineHeight: 17 },
  });
