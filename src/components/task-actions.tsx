import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { classHours, useClassBlock } from '@/lib/classes';
import { addDays } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { classEvent, ruleEvents, taskEvent } from '@/lib/ics';
import { isClassTask, useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import { repeatLabel } from '@/lib/repeat';
import type { Task } from '@/types/models';
import { CloseIcon, PencilIcon, PinIcon, TrashIcon } from './icons';
import { IcsButton } from './ics-button';
import { CancelButton, SheetHeader, sheetTop } from './sheet-ui';
import { showToast } from './toast';

interface Props {
  task: Task | null;
  onClose: () => void;
  onEditFull: (task: Task) => void;
}

/** Uzun basınca açılan hızlı işlemler: yeniden adlandır, listeden kaldır, sil. */
export function TaskActions({ task, onClose, onEditFull }: Props) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const rules = useAppStore((s) => s.rules);
  const renameTask = useAppStore((s) => s.renameTask);
  const hideTask = useAppStore((s) => s.hideTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const toggleTask = useAppStore((s) => s.toggleTask);
  const updateTask = useAppStore((s) => s.updateTask);
  const deleteRule = useAppStore((s) => s.deleteRule);
  const setClassCancelled = useAppStore((s) => s.setClassCancelled);
  const today = useAppStore((s) => s.today);
  const block = useClassBlock(task);

  const [title, setTitle] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [shownId, setShownId] = useState<string | null>(null);
  if ((task?.id ?? null) !== shownId) {
    setShownId(task?.id ?? null);
    setTitle(task?.title ?? '');
    setConfirmDelete(false);
    setConfirmStop(false);
  }

  if (!task) return null;
  const isClass = isClassTask(task);
  // Dersin adı ve saati programdan gelir; buradan değiştirilemez, silinemez.
  const locked = isClass;
  const rule = task.ruleId ? rules.find((r) => r.id === task.ruleId) : undefined;
  // Kullanıcının sabit görevi: kaldırılabilir.
  const userRule = rule && rule.active ? rule : undefined;
  const done = task.status === 'done';
  const renamed = title.trim().length > 0 && title.trim() !== task.title;
  // Bugünün (ya da gecikmiş) tek seferlik görevi yarına taşınabilir; ders ve sabit görev kopyası taşınmaz.
  const canPostpone = !done && !isClass && !userRule && !!task.planDate && task.planDate <= today;

  const saveName = () => {
    if (renamed && !locked) renameTask(task.id, title);
    onClose();
  };
  const close = onClose;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Kapat" />
        <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.lg }]}>
          <SheetHeader title={isClass ? 'Ders' : 'Görev'} onClose={close} />

          {isClass ? (
            <Text style={styles.classInfo}>
              {block ? [classHours(block), block.room, block.teacher].filter(Boolean).join(' · ') : 'Ders'}
            </Text>
          ) : userRule ? (
            <View style={styles.lockedRow}>
              <PinIcon size={14} color={t.cat.call} />
              <Text style={styles.lockedText}>{`Sabit görev · ${repeatLabel(userRule)}`}</Text>
            </View>
          ) : null}

          <View style={styles.renameRow}>
            <TextInput
              value={title}
              onChangeText={setTitle}
              editable={!locked}
              style={[styles.input, locked && { color: t.textDim }]}
              placeholder="Görev adı"
              placeholderTextColor={t.textFaint}
              returnKeyType="done"
              onSubmitEditing={saveName}
              accessibilityLabel="Görev adı"
            />
            {renamed && !locked ? (
              <Pressable
                onPress={() => {
                  haptic.complete();
                  saveName();
                }}
                style={styles.saveBtn}>
                <Text style={styles.saveText}>Kaydet</Text>
              </Pressable>
            ) : null}
          </View>

          {task.status !== 'done' && (task.dueDate || task.planDate) ? (
            <IcsButton name={task.title} events={() => (userRule ? ruleEvents(userRule, today) : block ? [classEvent(block, task.planDate ?? today)] : [taskEvent(task)].filter((x) => x !== null))} />
          ) : null}
          <View style={styles.actions}>
            {isClass && !done && task.planDate === today && block ? (
              <Action
                icon={<CloseIcon size={16} color={t.text} />}
                label="Bugün ders yok"
                hint="Zinciri etkilemez. Ders programından geri alabilirsin."
                onPress={() => {
                  setClassCancelled(block.id, true);
                  haptic.tap();
                  onClose();
                }}
              />
            ) : null}
            {!isClass ? <Action
              icon={<PencilIcon size={18} color={t.text} />}
              label={userRule ? 'Ayrıntıları ve günleri düzenle' : 'Tüm ayrıntıları düzenle'}
              onPress={() => {
                if (renamed && !locked) renameTask(task.id, title);
                onEditFull(task);
              }}
            /> : null}
            {canPostpone ? (
              <Action
                icon={<Text style={{ fontSize: 16, fontWeight: '800', color: t.text }}>→</Text>}
                label="Yarına aktar"
                hint="Ayrıntıları korunur, bugünkü listeden çıkar."
                onPress={() => {
                  if (renamed) renameTask(task.id, title);
                  updateTask(task.id, { planDate: addDays(today, 1) });
                  haptic.complete();
                  onClose();
                  showToast('Yarına aktarıldı');
                }}
              />
            ) : null}
            {done ? (
              <Action
                icon={<CloseIcon size={16} color={t.text} />}
                label="Tamamlanmadı olarak geri al"
                onPress={() => {
                  toggleTask(task.id);
                  haptic.tap();
                  onClose();
                }}
              />
            ) : null}
            {done && !locked ? (
              <Action
                icon={<CloseIcon size={16} color={t.accent} />}
                label="Listeden kaldır"
                hint="Halkadaki puanı korunur."
                onPress={() => {
                  hideTask(task.id);
                  haptic.complete();
                  onClose();
                }}
              />
            ) : null}
            {!locked ? (
              <Action
                icon={<TrashIcon size={18} color={t.danger} />}
                label={confirmDelete ? 'Emin misin? Silmek için tekrar dokun' : 'Görevi sil'}
                hint={done ? 'Silinen görevin puanı halkadan düşer.' : undefined}
                danger
                onPress={() => {
                  if (!confirmDelete) {
                    haptic.tap();
                    setConfirmDelete(true);
                    return;
                  }
                  deleteTask(task.id);
                  haptic.tap();
                  onClose();
                }}
              />
            ) : null}
            {userRule ? (
              <Action
                icon={<PinIcon size={16} color={t.danger} />}
                label={confirmStop ? 'Emin misin? Kaldırmak için tekrar dokun' : 'Sabit görevi tamamen kaldır'}
                hint="Tekrar durur ve bekleyen kopyaları silinir. (“Görevi sil” yalnızca bugünkünü siler.)"
                danger
                onPress={() => {
                  if (!confirmStop) {
                    haptic.tap();
                    setConfirmStop(true);
                    return;
                  }
                  deleteRule(userRule.id);
                  haptic.tap();
                  onClose();
                }}
              />
            ) : null}
          </View>
          <CancelButton onPress={close} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Action({
  icon,
  label,
  hint,
  danger,
  onPress,
}: {
  icon: React.ReactNode;
  label: string;
  hint?: string;
  danger?: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.action, pressed && { backgroundColor: t.surface2 }]}>
      {icon}
      <View style={{ flex: 1 }}>
        <Text style={[styles.actionText, danger && { color: t.danger }]}>{label}</Text>
        {hint ? <Text style={styles.actionHint}>{hint}</Text> : null}
      </View>
    </Pressable>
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
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    ...t.sheet(),
  },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: t.round(3), backgroundColor: t.border, marginBottom: S.xs },
  classInfo: { color: t.course, fontSize: 13, fontWeight: '700' },
  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lockedText: { color: t.cat.call, fontSize: 13, fontWeight: '700' },
  renameRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
  input: {
    flex: 1,
    backgroundColor: t.surface,
    borderRadius: t.r.md,
    borderWidth: t.edge(1),
    borderColor: t.border,
    color: t.text,
    fontSize: 17,
    fontWeight: '600',
    paddingHorizontal: S.lg,
    paddingVertical: 13,
    ...t.sunken(),
  },
  saveBtn: { backgroundColor: t.accent, borderRadius: t.r.md, paddingHorizontal: S.lg, paddingVertical: 14, ...t.raised(t.accentDeep) },
  saveText: { color: t.onAccent, fontWeight: '800', fontSize: 15 },
  actions: { backgroundColor: t.surface, borderRadius: t.r.lg, borderWidth: t.edge(1), borderColor: t.border, overflow: 'hidden', ...t.panel() },
  action: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: 15 },
  actionText: { color: t.text, fontSize: 15, fontWeight: '700' },
  actionHint: { color: t.textFaint, fontSize: 12, marginTop: 2 },
});
