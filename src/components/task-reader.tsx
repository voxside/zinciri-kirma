// Uzun görev metni için okuma paneli: tam metin, açıklama ve hızlı düzenleme.

import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { formatLongDate } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { isClassTask, isLockedTask, useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { Task } from '@/types/models';
import { CategoryIcon } from './ui';
import { CancelButton, SheetHeader, sheetTop } from './sheet-ui';

const LONG = 58;

/** Kartta kırpılabilecek metin ya da açıklama var mı? */
export const isReadable = (task: Pick<Task, 'title' | 'notes'>) =>
  task.title.length > LONG || task.title.includes('\n') || !!task.notes;

export function TaskReader({ task, onClose }: { task: Task; onClose: () => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const updateTask = useAppStore((s) => s.updateTask);
  const fixedTitle = useAppStore((s) => isLockedTask(task, s.rules)) || isClassTask(task);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes ?? '');
  const valid = fixedTitle || title.trim().length > 0;

  const save = () => {
    if (!valid) return;
    updateTask(task.id, { ...(fixedTitle ? {} : { title: title.trim() }), notes: notes.trim() || undefined });
    haptic.complete();
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat" />
        <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.lg }]}>
          <SheetHeader onClose={onClose}>
            <View style={styles.kicker}>
              <CategoryIcon category={task.category} size={16} />
              <Text style={styles.meta}>
                {[task.dueTime, task.estMinutes && `${task.estMinutes} dk`, task.dueDate && formatLongDate(task.dueDate)]
                  .filter(Boolean)
                  .join(' · ') || 'Görev'}
              </Text>
            </View>
          </SheetHeader>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {editing ? (
              <>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  editable={!fixedTitle}
                  multiline
                  placeholder="Görev"
                  placeholderTextColor={t.textFaint}
                  accessibilityLabel="Görev metni"
                  style={[styles.input, styles.inputTitle, fixedTitle && { color: t.textDim }]}
                />
                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                  maxLength={4000}
                  placeholder="Açıklama"
                  placeholderTextColor={t.textFaint}
                  accessibilityLabel="Açıklama"
                  style={[styles.input, { minHeight: 140 }]}
                />
              </>
            ) : (
              <>
                <Text style={styles.title} selectable>
                  {task.title}
                </Text>
                {task.notes ? (
                  <Text style={styles.notes} selectable>
                    {task.notes}
                  </Text>
                ) : (
                  <Text style={styles.meta}>Açıklama yok. “Düzenle” ile ekleyebilirsin.</Text>
                )}
              </>
            )}
          </ScrollView>
          <View style={styles.actions}>
            <CancelButton grow label={editing ? 'Vazgeç' : 'Kapat'} onPress={onClose} />
            <Pressable
              onPress={editing ? save : () => setEditing(true)}
              disabled={editing && !valid}
              accessibilityRole="button"
              style={[styles.primary, editing && !valid && { opacity: 0.4 }]}>
              <Text style={styles.primaryText}>{editing ? 'Kaydet' : 'Düzenle'}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: t.backdrop },
    sheet: {
      backgroundColor: t.bg,
      borderTopLeftRadius: t.r.xl,
      borderTopRightRadius: t.r.xl,
      borderWidth: t.edge(1),
      borderColor: t.border,
      padding: S.lg,
      gap: S.md,
      maxHeight: '90%',
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
    },
    kicker: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    content: { gap: S.md, paddingBottom: S.sm },
    title: { color: t.text, fontSize: 20, fontWeight: '700', lineHeight: 29 },
    notes: { color: t.text, fontSize: 16, lineHeight: 25 },
    meta: { color: t.textDim, fontSize: 13, lineHeight: 18, fontWeight: '600' },
    input: {
      backgroundColor: t.surface,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      color: t.text,
      fontSize: 16,
      lineHeight: 24,
      padding: S.md,
      textAlignVertical: 'top',
      ...t.sunken(),
    },
    inputTitle: { minHeight: 90, fontWeight: '700' },
    actions: { flexDirection: 'row', gap: S.sm },
    primary: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: t.r.md, backgroundColor: t.accent, ...t.raised(t.accentDeep) },
    primaryText: { color: t.onAccent, fontSize: 16, fontWeight: '800' },
  });
