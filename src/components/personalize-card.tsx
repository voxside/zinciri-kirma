// Kişiselleştirme: Ayarlar'daki kart + ayar sayfası. Değişiklik anında uygulanır ve hesaba kaydedilir.

import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, THEMES, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { allowScenery, usePerfGuard } from '@/lib/perf-guard';
import { useSyncStatus } from '@/lib/sync';
import { ACCENTS, PRIMARIES, tintHex, type Tint } from '@/shared/palette';
import { NAME_MAX, type Prefs } from '@/shared/settings';
import { resetPrefs, setPrefs, usePrefs } from '@/store/settings-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import { ChevronIcon, CheckIcon } from './icons';
import { TimeInput } from './pickers';
import { Switch } from './switch';
import { SheetHeader, sheetTop } from './sheet-ui';
import { Segmented } from './ui';

export function PersonalizeCard() {
  const styles = useStyles(makeStyles);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => {
          haptic.tap();
          setOpen(true);
        }}
        accessibilityRole="button"
        style={styles.card}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>Kişiselleştirme</Text>
        </View>
        <ChevronIcon />
      </Pressable>
      {open ? <PersonalizeSheet onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function PersonalizeSheet({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const prefs = usePrefs();
  const slow = usePerfGuard((s) => s.mark === 'slow');
  const status = useSyncStatus((s) => s.status);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat" />
        <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.lg }]}>
          <SheetHeader title="Kişiselleştirme" onClose={onClose} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
            <Group title="Ana sayfada görünen ad">
              <NameInput key={prefs.name} value={prefs.name} />
            </Group>

            <Group title="Uyanma ve uyuma saati (su dünyasında Günaydın ve uyku)">
              <View style={styles.times}>
                <View style={styles.timeCol}>
                  <Text style={styles.timeLabel}>Uyanma</Text>
                  <TimeInput label="Uyanma" value={prefs.wakeTime} onChange={(v) => v && v !== prefs.sleepTime && setPrefs({ wakeTime: v })} />
                </View>
                <View style={styles.timeCol}>
                  <Text style={styles.timeLabel}>Uyuma</Text>
                  <TimeInput label="Uyuma" value={prefs.sleepTime} onChange={(v) => v && v !== prefs.wakeTime && setPrefs({ sleepTime: v })} />
                </View>
              </View>
            </Group>

            <Group title="Ana renk">
              <Swatches options={PRIMARIES} base={THEMES[t.mode].primary} value={prefs.primary} onChange={(primary) => setPrefs({ primary })} />
            </Group>
            <Group title="Vurgu rengi">
              <Swatches options={ACCENTS} base={THEMES[t.mode].accent} value={prefs.accent} onChange={(accent) => setPrefs({ accent })} />
            </Group>

            <Group title="Görünüm">
              <Segmented<Prefs['themeMode']>
                value={prefs.themeMode}
                onChange={(themeMode) => setPrefs({ themeMode })}
                options={[
                  { value: 'auto', label: 'Saate göre' },
                  { value: 'day', label: 'Gündüz' },
                  { value: 'night', label: 'Akşam' },
                ]}
              />
            </Group>

            <Group title="Çizim">
              <Segmented<Prefs['look']>
                value={prefs.look}
                onChange={(look) => setPrefs({ look })}
                options={[
                  { value: 'glass', label: 'Cam' },
                  { value: 'pixel', label: 'Piksel' },
                ]}
              />
            </Group>

            <Group title="Ana sayfa">
              <View style={styles.list}>
                <Toggle label="Günlük brief" k="showBrief" prefs={prefs} />
                <Toggle label="Seri alevi" k="showStreak" prefs={prefs} />
                <Toggle label="Sıradaki görevin adı" k="showNext" prefs={prefs} />
                <Toggle label="Canlı arka plan" k="scenery" prefs={prefs} />
                {prefs.scenery && slow ? (
                  <View style={styles.slow}>
                    <Text style={[styles.hint, { flex: 1 }]}>Bu cihazda akıcı çalışmadığı için kendiliğinden kapandı.</Text>
                    <Pressable onPress={allowScenery} accessibilityRole="button" hitSlop={8}>
                      <Text style={styles.slowLink}>Yine de aç</Text>
                    </Pressable>
                  </View>
                ) : null}
                <Toggle label="Kutlama efektleri" k="celebrations" prefs={prefs} />
              </View>
            </Group>

            <Text style={styles.hint}>
              {status === 'signed_out' || status === 'off'
                ? 'Giriş yapmadığın için bu ayarlar yalnızca bu cihazda saklanıyor.'
                : 'Ayarların hesabına kaydedilir ve diğer cihazlarında da geçerli olur.'}
            </Text>
            <Pressable
              onPress={() => {
                haptic.tap();
                if (!confirmReset) return setConfirmReset(true);
                resetPrefs();
                setConfirmReset(false);
              }}
              accessibilityRole="button"
              style={styles.reset}>
              <Text style={styles.resetText}>{confirmReset ? 'Emin misin? Tekrar dokun' : 'Varsayılana dön'}</Text>
            </Pressable>
          </ScrollView>
          <Pressable onPress={onClose} accessibilityRole="button" style={styles.done}>
            <Text style={styles.doneText}>Tamam</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Ad, yazma bitince ya da sayfa kapanınca kaydedilir (her harfte eşitleme yapılmasın). */
function NameInput({ value }: { value: string }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const [text, setText] = useState(value);
  const latest = useRef(value);
  const commit = () => {
    const name = latest.current.trim();
    if (name !== value) setPrefs({ name });
  };
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });
  useEffect(() => () => commitRef.current(), []);

  return (
    <TextInput
      value={text}
      onChangeText={(v) => {
        latest.current = v;
        setText(v);
      }}
      onBlur={commit}
      onSubmitEditing={commit}
      maxLength={NAME_MAX}
      returnKeyType="done"
      placeholder="Örn. adın ya da bir söz (isteğe bağlı)"
      placeholderTextColor={t.textFaint}
      accessibilityLabel="Ana sayfada görünen ad"
      style={styles.input}
    />
  );
}

function Swatches({
  options,
  base,
  value,
  onChange,
}: {
  options: Record<string, Tint & { label: string }>;
  base: string;
  value: string;
  onChange: (id: string) => void;
}) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.swatches}>
      {Object.entries(options).map(([id, o]) => {
        const on = id === value;
        return (
          <Pressable
            key={id}
            onPress={() => {
              haptic.tap();
              onChange(id);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.label}
            style={styles.swatch}>
            <View style={[styles.dot, { backgroundColor: tintHex(base, o) }, on && { borderColor: t.text }]}>
              {on ? <CheckIcon size={18} color={t.mode === 'day' ? '#FFFFFF' : '#04191C'} /> : null}
            </View>
            <Text style={[styles.swatchText, on && { color: t.text }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type BoolKey = 'showBrief' | 'showStreak' | 'showNext' | 'celebrations' | 'scenery';

function Toggle({ label, hint, k, prefs }: { label: string; hint?: string; k: BoolKey; prefs: Prefs }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.toggle}>
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleText}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Switch
        value={prefs[k]}
        onValueChange={(v) => setPrefs({ [k]: v })}
        accessibilityLabel={label}
      />
    </View>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={{ gap: S.sm }}>
      <Text style={styles.label}>{title}</Text>
      {children}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    times: { flexDirection: 'row', flexWrap: 'wrap', gap: S.xl },
    timeCol: { gap: S.xs },
    timeLabel: { color: t.textDim, fontSize: 13, fontWeight: '700' },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.md,
      padding: S.lg,
      borderRadius: t.r.lg,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      ...t.panel(),
    },
    cardTitle: { color: t.text, fontSize: 16, fontWeight: '800' },
    chevron: { color: t.textDim, fontSize: 22, fontWeight: '700' },
    hint: { color: t.textDim, fontSize: 13, lineHeight: 18 },
    slow: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.xs },
    slowLink: { color: t.accentText, fontSize: 13, fontWeight: '800' },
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
    heading: { color: t.text, fontSize: 20, fontWeight: '800' },
    form: { gap: S.xl, paddingBottom: S.sm, paddingRight: S.md },
    label: { color: t.textDim, fontSize: 13, fontWeight: '700' },
    input: {
      backgroundColor: t.surface,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      color: t.text,
      fontSize: 16,
      fontWeight: '600',
      paddingHorizontal: S.md,
      paddingVertical: 12,
      ...t.sunken(),
    },
    swatches: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 2 },
    swatch: { alignItems: 'center', gap: 4, minWidth: 46 },
    dot: { width: 42, height: 42, borderRadius: t.round(21), borderWidth: t.edge(3), borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
    swatchText: { color: t.textDim, fontSize: 12, fontWeight: '700' },
    list: { borderRadius: t.r.lg, backgroundColor: t.surface, borderWidth: t.edge(1), borderColor: t.border, paddingHorizontal: S.lg, ...t.panel() },
    toggle: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 52, paddingVertical: 6 },
    toggleText: { color: t.text, fontSize: 15, fontWeight: '700' },
    reset: { alignItems: 'center', paddingVertical: 13, borderRadius: t.r.md, borderWidth: t.edge(1), borderColor: t.border },
    resetText: { color: t.danger, fontSize: 14, fontWeight: '700' },
    done: { alignItems: 'center', paddingVertical: 16, borderRadius: t.r.md, backgroundColor: t.accent, ...t.raised(t.accentDeep) },
    doneText: { color: t.onAccent, fontSize: 16, fontWeight: '800' },
  });
