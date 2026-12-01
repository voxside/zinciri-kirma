// Ders ekleme / düzenleme formu.

import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { classHours } from '@/lib/classes';
import { haptic } from '@/lib/haptics';
import { conflicts, WEEK_ORDER, WEEKDAY_ABBR } from '@/shared/schedule';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { ClassBlock, ClassInput } from '@/types/models';
import { Chip, TimePicker } from './pickers';
import { CancelButton, SheetHeader, sheetTop } from './sheet-ui';

interface Props {
  /** null = kapalı */
  target: { block?: ClassBlock; weekday: number } | null;
  /** Yeni dersin dönemi */
  term: { from: string; until?: string };
  onClose: () => void;
}

export function ClassSheet({ target, term, onClose }: Props) {
  if (!target) return null;
  // Her açılış yeni form: önceki dersin alanları karışmasın.
  return <ClassForm key={target.block?.id ?? `new-${target.weekday}`} target={target} term={term} onClose={onClose} />;
}

function ClassForm({ target, term, onClose }: Props & { target: NonNullable<Props['target']> }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const blocks = useAppStore((s) => s.blocks);
  const addClasses = useAppStore((s) => s.addClasses);
  const updateClass = useAppStore((s) => s.updateClass);
  const deleteClass = useAppStore((s) => s.deleteClass);
  const b = target.block;

  const [title, setTitle] = useState(b?.title ?? '');
  const [code, setCode] = useState(b?.code ?? '');
  const [room, setRoom] = useState(b?.room ?? '');
  const [teacher, setTeacher] = useState(b?.teacher ?? '');
  const [weekday, setWeekday] = useState(target.weekday);
  const [start, setStart] = useState<string | undefined>(b?.startTime ?? '09:00');
  const [end, setEnd] = useState<string | undefined>(b?.endTime ?? '10:00');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const problem = !title.trim()
    ? 'Ders adını yaz.'
    : !start || !end
      ? 'Başlangıç ve bitiş saatini seç.'
      : end <= start
        ? 'Bitiş saati başlangıçtan sonra olmalı.'
        : null;
  const validFrom = b?.validFrom ?? term.from;
  const validUntil = b ? b.validUntil : term.until;
  const clash =
    start && end && end > start
      ? conflicts(blocks, { id: b?.id ?? '', weekday, startTime: start, endTime: end, validFrom, validUntil })
      : [];

  const save = () => {
    if (problem || !start || !end) return;
    const fields: ClassInput = {
      title: title.trim(),
      code: code.trim() || undefined,
      room: room.trim() || undefined,
      teacher: teacher.trim() || undefined,
      weekday,
      startTime: start,
      endTime: end,
      validFrom,
      validUntil,
    };
    if (b) updateClass(b.id, fields);
    else addClasses([fields]);
    haptic.complete();
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat" />
        <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.lg }]}>
          <SheetHeader title={b ? 'Dersi düzenle' : 'Yeni ders'} onClose={onClose} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
            <Field label="Ders adı">
              <TextInput
                value={title}
                onChangeText={setTitle}
                autoFocus={!b}
                placeholder="Ders adı"
                placeholderTextColor={t.textFaint}
                accessibilityLabel="Ders adı"
                style={styles.input}
              />
            </Field>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Field label="Kod">
                  <TextInput
                    value={code}
                    onChangeText={setCode}
                    autoCapitalize="characters"
                    placeholder="İsteğe bağlı"
                    placeholderTextColor={t.textFaint}
                    accessibilityLabel="Ders kodu"
                    style={styles.input}
                  />
                </Field>
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Salon">
                  <TextInput
                    value={room}
                    onChangeText={setRoom}
                    placeholder="İsteğe bağlı"
                    placeholderTextColor={t.textFaint}
                    accessibilityLabel="Salon"
                    style={styles.input}
                  />
                </Field>
              </View>
            </View>
            <Field label="Dersi veren">
              <TextInput
                value={teacher}
                onChangeText={setTeacher}
                placeholder="İsteğe bağlı"
                placeholderTextColor={t.textFaint}
                accessibilityLabel="Dersi veren"
                style={styles.input}
              />
            </Field>
            <Field label="Gün">
              <View style={styles.chips}>
                {WEEK_ORDER.map((d) => (
                  <Chip key={d} label={WEEKDAY_ABBR[d]} active={weekday === d} onPress={() => setWeekday(d)} />
                ))}
              </View>
            </Field>
            <Field label="Başlangıç">
              <TimePicker value={start} onChange={setStart} />
            </Field>
            <Field label="Bitiş">
              <TimePicker value={end} onChange={setEnd} />
            </Field>
            {clash.length > 0 ? (
              <Text style={styles.warn}>
                Çakışıyor: {clash.map((c) => `${c.code ?? c.title} (${classHours(c)})`).join(', ')}. Yine de
                kaydedebilirsin.
              </Text>
            ) : null}
            {b ? (
              <Pressable
                onPress={() => {
                  haptic.tap();
                  if (!confirmDelete) return setConfirmDelete(true);
                  deleteClass(b.id);
                  onClose();
                }}
                accessibilityRole="button"
                style={styles.delete}>
                <Text style={styles.deleteText}>
                  {confirmDelete ? 'Emin misin? Silmek için tekrar dokun' : 'Dersi programdan sil'}
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
          {problem ? <Text style={styles.problem}>{problem}</Text> : null}
          <Pressable
            disabled={!!problem}
            onPress={save}
            accessibilityRole="button"
            style={[styles.save, !!problem && { opacity: 0.4 }]}>
            <Text style={styles.saveText}>{b ? 'Kaydet' : 'Dersi ekle'}</Text>
          </Pressable>
          <CancelButton onPress={onClose} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      {children}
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
      paddingHorizontal: S.lg,
      paddingTop: S.sm,
      gap: S.md,
      maxHeight: '94%',
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
      ...t.sheet(),
    },
    handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: t.round(3), backgroundColor: t.border },
    heading: { color: t.text, fontSize: 20, fontWeight: '800' },
    form: { gap: S.lg, paddingBottom: S.sm, paddingRight: 2 },
    row: { flexDirection: 'row', gap: S.md },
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
      width: '100%',
      ...t.sunken(),
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    warn: { color: t.course, fontSize: 13, fontWeight: '700', lineHeight: 18 },
    problem: { color: t.textDim, fontSize: 13, textAlign: 'center' },
    delete: { alignItems: 'center', paddingVertical: 13, borderRadius: t.r.md, borderWidth: t.edge(1), borderColor: t.border },
    deleteText: { color: t.danger, fontSize: 14, fontWeight: '700' },
    save: { alignItems: 'center', paddingVertical: 16, borderRadius: t.r.md, backgroundColor: t.accent, ...t.raised(t.accentDeep) },
    saveText: { color: t.onAccent, fontSize: 16, fontWeight: '800' },
  });
