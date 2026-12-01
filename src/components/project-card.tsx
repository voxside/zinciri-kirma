import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { diffDays } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { taskEvent } from '@/lib/ics';
import { countdownLabel } from '@/lib/order';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { Task } from '@/types/models';
import { BriefcaseIcon, CheckIcon, ReadIcon } from './icons';
import { IcsButton } from './ics-button';
import { ProgressBar } from './progress-bar';
import { isReadable, TaskReader } from './task-reader';

const fmtHours = (min: number) => {
  const h = min / 60;
  return h >= 1 ? `${+h.toFixed(1)} sa` : `${min} dk`;
};

/** İş odaklı proje kartı: ilerleme çubuğu, teslim geri sayımı, günlük pay. */
export function ProjectCard({ task, onOpenActions }: { task: Task; onOpenActions: (t: Task) => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const today = useAppStore((s) => s.today);
  const setProgress = useAppStore((s) => s.setProgress);
  const restoreProject = useAppStore((s) => s.restoreProject);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const [reading, setReading] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const readable = isReadable(task);
  const addProjectSession = useAppStore((s) => s.addProjectSession);
  const sessionToday = useAppStore((s) =>
    s.tasks.some((x) => x.sourceRef === `project:${task.id}` && x.planDate === s.today),
  );

  const progress = task.progress ?? 0;
  const done = task.status === 'done';
  const daysLeft = task.dueDate ? diffDays(today, task.dueDate) : undefined;
  const urgent = daysLeft !== undefined && daysLeft <= 2 && !done;
  const remaining = task.effortMinutes ? Math.round(task.effortMinutes * (1 - progress / 100)) : undefined;
  const perDay =
    remaining && daysLeft !== undefined && daysLeft > 0 ? Math.round(remaining / daysLeft) : undefined;

  const step = (delta: number) => {
    haptic.tap();
    setProgress(task.id, progress + delta);
  };

  return (
    <>
    <Pressable
      onPress={readable ? () => setReading(true) : undefined}
      onLongPress={() => {
        haptic.tap();
        onOpenActions(task);
      }}
      delayLongPress={350}
      accessibilityHint="Uzun bas: yeniden adlandır, düzenle veya sil."
      style={[styles.card, urgent && { borderColor: t.accent }, done && { borderLeftColor: t.primary }]}>
      <View style={styles.top}>
        <BriefcaseIcon size={16} color={t.cat.project} />
        <Text style={[styles.title, done && styles.titleDone]} numberOfLines={2}>
          {task.title}
        </Text>
        {readable ? (
          <Pressable
            onPress={() => {
              haptic.tap();
              setReading(true);
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`${task.title}: detay, oku`}
            style={styles.readIcon}>
            <ReadIcon size={16} color={t.primary} />
          </Pressable>
        ) : null}
        {task.dueDate && !done ? <IcsButton icon name={task.title} events={() => [taskEvent(task)].filter((x) => x !== null)} /> : null}
        {task.dueDate ? (
          <View style={[styles.deadline, urgent && { backgroundColor: t.accent }]}>
            <Text style={[styles.deadlineText, urgent && { color: t.onAccent }]}>
              {done ? 'Teslim edildi' : countdownLabel(today, task.dueDate)}
            </Text>
          </View>
        ) : null}
      </View>

      <ProgressBar value={progress / 100} color={done ? t.primary : t.cat.project} label={`${task.title} ilerlemesi`} />

      <View style={styles.metaRow}>
        <Text style={styles.meta}>%{progress}</Text>
        {task.effortMinutes ? <Text style={styles.meta}>Efor {fmtHours(task.effortMinutes)}</Text> : null}
        {task.spanDays ? <Text style={styles.meta}>{task.spanDays} güne yayılı</Text> : null}
        {perDay && !done ? <Text style={[styles.meta, { color: t.text }]}>günde ~{fmtHours(perDay)}</Text> : null}
      </View>

      {!done ? (
        <View style={styles.actions}>
          <Btn label="−10%" onPress={() => step(-10)} />
          <Btn label="+10%" onPress={() => step(10)} />
          <Btn
            label={sessionToday ? 'Bugün eklendi' : 'Bugüne ekle'}
            primary
            disabled={sessionToday}
            onPress={() => {
              haptic.complete();
              addProjectSession(task.id);
            }}
          />
          <Pressable
            hitSlop={8}
            accessibilityLabel="Projeyi tamamla"
            onPress={() => {
              setProgress(task.id, 100);
            }}
            style={styles.doneBtn}>
            <CheckIcon size={16} color={t.primary} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.actions}>
          <Btn
            label="Geri al"
            onPress={() => {
              haptic.tap();
              restoreProject(task.id);
            }}
          />
          <Btn
            label={confirmRemove ? 'Emin misin? Tekrar dokun' : 'Kalıcı kaldır'}
            danger
            onPress={() => {
              haptic.tap();
              if (!confirmRemove) return setConfirmRemove(true);
              deleteTask(task.id);
            }}
          />
        </View>
      )}
    </Pressable>
    {reading ? <TaskReader task={task} onClose={() => setReading(false)} /> : null}
    </>
  );
}

function Btn({
  label,
  onPress,
  primary,
  disabled,
  danger,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  danger?: boolean;
}) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={[styles.btn, primary && styles.btnPrimary, danger && styles.btnDanger, disabled && { opacity: 0.5 }]}>
      <Text style={[styles.btnText, primary && styles.btnPrimaryText, danger && styles.btnDangerText]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      padding: S.lg,
      borderRadius: t.r.lg,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      borderLeftWidth: t.edge(4),
      borderLeftColor: t.cat.project,
      gap: S.sm,
      ...t.panel(),
    },
    top: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    title: { flex: 1, color: t.text, fontSize: 16, fontWeight: '800', lineHeight: 21 },
    titleDone: { textDecorationLine: 'line-through', color: t.textDim },
    deadline: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: t.r.pill, backgroundColor: t.surface2 },
    deadlineText: { color: t.text, fontSize: 12, fontWeight: '800' },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: S.md },
    meta: { color: t.textDim, fontSize: 12, fontWeight: '700' },
    actions: { flexDirection: 'row', gap: S.sm, alignItems: 'center', marginTop: 2 },
    btn: {
      paddingHorizontal: 12,
      minHeight: 40,
      justifyContent: 'center',
      paddingVertical: 8,
      borderRadius: t.r.md,
      backgroundColor: t.surface2,
    },
    btnPrimary: { backgroundColor: t.accent, flex: 1, alignItems: 'center', ...t.raised(t.accentDeep) },
    btnDanger: { flex: 1, alignItems: 'center', backgroundColor: 'transparent', borderWidth: t.edge(1), borderColor: t.danger + '88' },
    btnDangerText: { color: t.danger },
    readIcon: { width: 32, height: 32, borderRadius: t.round(16), alignItems: 'center', justifyContent: 'center', backgroundColor: t.primarySoft },
    btnText: { color: t.text, fontSize: 13, fontWeight: '800' },
    btnPrimaryText: { color: t.onAccent },
    doneBtn: {
      width: 36,
      height: 36,
      borderRadius: t.round(18),
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: t.edge(1.5),
      borderColor: t.primary,
    },
  });
