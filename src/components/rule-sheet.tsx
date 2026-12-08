// Sabit görevin kendisi: bugün vadesi olmasa da günleri düzenlenir ya da tamamen kaldırılır.

import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { ruleEvents } from '@/lib/ics';
import { repeatLabel, repeatOf, repeatProblem, ruleRepeat } from '@/lib/repeat';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { RecurringRule } from '@/types/models';
import { ChevronIcon, PinIcon } from './icons';
import { IcsButton } from './ics-button';
import { TimePicker } from './pickers';
import { RepeatPanel } from './repeat-panel';
import { CancelButton, SheetHeader, sheetTop } from './sheet-ui';

export function RuleSheet({ rule, onClose }: { rule: RecurringRule; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const today = useAppStore((s) => s.today);
  const update = useAppStore((s) => s.updateRuleRepeat);
  const updateDetails = useAppStore((s) => s.updateRuleDetails);
  const t = useTheme();
  const [name, setName] = useState(rule.title);
  const [time, setTime] = useState<string | undefined>(rule.dueTime);
  const remove = useAppStore((s) => s.deleteRule);
  const [repeat, setRepeat] = useState(() => repeatOf(rule));
  const [confirm, setConfirm] = useState(false);
  const problem = repeatProblem(repeat);

  const save = () => {
    const days = ruleRepeat(repeat);
    if (!days) return;
    if (JSON.stringify(days) !== JSON.stringify(ruleRepeat(repeatOf(rule)))) update(rule.id, days);
    if ((name.trim() && name.trim() !== rule.title) || (time ?? '') !== (rule.dueTime ?? '')) updateDetails(rule.id, { title: name, dueTime: time ?? null });
    haptic.complete();
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat" />
        <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.lg }]}>
          <SheetHeader title="Rutin" onClose={onClose} />
          <ScrollView contentContainerStyle={styles.content}>
            <TextInput
              value={name}
              onChangeText={setName}
              maxLength={80}
              placeholder="Rutin adı"
              placeholderTextColor={t.textFaint}
              accessibilityLabel="Rutin adı"
              style={styles.nameInput}
            />
            <View style={{ gap: 6 }}>
              <Text style={styles.text}>Saat (isteğe bağlı)</Text>
              <TimePicker value={time} onChange={setTime} />
            </View>
            <IcsButton name={rule.title} events={() => ruleEvents(rule, today)} />
                <RepeatPanel value={repeat} onChange={setRepeat} today={today} allowOnce={false} anchor={rule.anchorDate} />
                <Pressable
                  onPress={() => {
                    haptic.tap();
                    if (!confirm) return setConfirm(true);
                    remove(rule.id);
                    onClose();
                  }}
                  accessibilityRole="button"
                  style={styles.delete}>
                  <Text style={styles.deleteText}>{confirm ? 'Emin misin? Kaldırmak için tekrar dokun' : 'Rutini tamamen kaldır'}</Text>
                </Pressable>
          </ScrollView>
          <View style={styles.actions}>
            <CancelButton grow label="Vazgeç" onPress={onClose} />
            <Pressable disabled={!!problem} onPress={save} accessibilityRole="button" style={[styles.save, !!problem && { opacity: 0.4 }]}>
              <Text style={styles.saveText}>Kaydet</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Bugün listede olmayan sabit görevler: günü gelene dek buradan düzenlenir. */
export function ScheduledRules({ category }: { category: RecurringRule['category'] }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const rules = useAppStore((s) => s.rules);
  const tasks = useAppStore((s) => s.tasks);
  const today = useAppStore((s) => s.today);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rules.find((r) => r.id === openId && r.active);
  const list = rules.filter(
    (r) =>
      r.active &&
      r.category === category &&
      !tasks.some((x) => x.ruleId === r.id && !x.hiddenAt && (x.status === 'pending' || (x.status === 'done' && x.planDate === today))),
  );
  if (list.length === 0) return null;
  return (
    <View style={styles.list}>
      <Text style={styles.heading}>Günü gelince çıkacaklar · {list.length}</Text>
      {list.map((r) => (
        <Pressable
          key={r.id}
          onPress={() => {
            haptic.tap();
            setOpenId(r.id);
          }}
          accessibilityRole="button"
          accessibilityHint="Dokun: günlerini düzenle veya kaldır"
          style={({ pressed }) => [styles.row, pressed && { backgroundColor: t.surface2 }]}>
          <PinIcon size={13} color={t.cat.call} />
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle} numberOfLines={2}>
              {r.title}
            </Text>
            <Text style={styles.text}>{[repeatLabel(r), r.dueTime].filter(Boolean).join(' · ')}</Text>
          </View>
          <ChevronIcon />
        </Pressable>
      ))}
      {open ? <RuleSheet key={open.id} rule={open} onClose={() => setOpenId(null)} /> : null}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: t.backdrop },
    sheet: {
      backgroundColor: t.sheetBg,
      borderTopLeftRadius: t.r.xl,
      borderTopRightRadius: t.r.xl,
      borderWidth: t.edge(1),
      borderColor: t.border,
      padding: S.lg,
      gap: S.md,
      maxHeight: '92%',
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
      ...t.sheet(),
    },
    content: { gap: S.lg, paddingBottom: S.sm, paddingRight: S.sm },
    title: { color: t.text, fontSize: 18, fontWeight: '800', lineHeight: 25 },
    nameInput: { color: t.text, fontSize: 18, fontWeight: '800', backgroundColor: t.surface, borderRadius: t.r.md, borderWidth: t.edge(1), borderColor: t.border, paddingHorizontal: S.md, paddingVertical: 11, ...t.sunken() },
    text: { color: t.textDim, fontSize: 13, lineHeight: 18 },
    delete: { alignItems: 'center', paddingVertical: 13, borderRadius: t.r.md, borderWidth: t.edge(1), borderColor: t.border },
    deleteText: { color: t.danger, fontSize: 14, fontWeight: '700' },
    actions: { flexDirection: 'row', gap: S.sm },
    save: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: t.r.md, backgroundColor: t.accent, ...t.raised(t.accentDeep) },
    saveText: { color: t.onAccent, fontSize: 16, fontWeight: '800' },
    list: { gap: S.sm, marginTop: S.xl },
    heading: { color: t.textDim, fontSize: 13, fontWeight: '800' },
    row: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 52, padding: S.md, borderRadius: t.r.md, backgroundColor: t.surface, borderWidth: t.edge(1), borderColor: t.border, ...t.panel() },
    rowTitle: { color: t.text, fontSize: 15, fontWeight: '700', lineHeight: 20 },
    chevron: { color: t.textDim, fontSize: 22, fontWeight: '700' },
  });
