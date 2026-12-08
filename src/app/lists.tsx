import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FuzuliCard, MoveChip } from '@/components/fuzuli-card';
import { CapIcon } from '@/components/icons';
import { MyRoutines } from '@/components/my-routines';
import { ProjectCard } from '@/components/project-card';
import { ScheduledRules } from '@/components/rule-sheet';
import { ScheduleSheet } from '@/components/schedule-sheet';
import { TaskActions } from '@/components/task-actions';
import { formatPrice, TaskItem } from '@/components/task-item';
import { TaskSheet } from '@/components/task-sheet';
import { WeeklyGoals } from '@/components/weekly-goals';
import { CategoryIcon, Fab, SectionTitle, Segmented } from '@/components/ui';
import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { dayKey } from '@/lib/date';
import { isFuzuli, splitShopping } from '@/shared/fuzuli';
import { sortTasks } from '@/lib/order';
import { isClassTask, useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import { CURRENCY_SYMBOL, LIST_CATEGORY, LIST_SHORT, type ListGroup, type ListKey, listOf, type Task, TASK_LISTS } from '@/types/models';

const EMPTY: Record<ListKey, string> = {
  todo: 'Rutin boş. Zinciri besleyecek küçük bir alışkanlığı + ile ekle.',
  task: 'Bugün yapılacak bir iş yok. Tek seferlik işlerini + ile ekle.',
  project: 'Henüz proje yok. Başlık, efor, süre ve teslim tarihiyle bir proje ekle.',
  shopping: 'Alışveriş listesi boş. Alınacakları + ile ekle.',
  call: 'Aranacak kimse yok. Uzun zamandır konuşmadığın biri var mı?',
};

export default function ListsScreen() {
  const t = useTheme();
  // Çok dar telefonda (iPhone SE ve altı) sekme simgesi yalnızca seçili sekmede kalır.
  const { width } = useWindowDimensions();
  const tiny = width < 340;
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const tasks = useAppStore((s) => s.tasks);
  const today = useAppStore((s) => s.today);
  const rules = useAppStore((s) => s.rules);
  // Üst sekme (Rutin · Proje · Görev) ve Görev'in alt sekmesi (Aranacak · Yapılacak · Alınacak).
  const [group, setGroup] = useState<ListGroup>('todo');
  const [sub, setSub] = useState<ListKey>('task');
  // Rutin sekmesi önce "Rutinlerim" (tüm rutinler) ile açılır; "Bugün" günün kopyalarını gösterir.
  const [routineView, setRoutineView] = useState<'mine' | 'today'>('mine');
  const mine = group === 'todo' && routineView === 'mine';
  const routineCount = rules.filter((r) => r.active && r.category === 'todo').length;
  const list: ListKey = group === 'tasks' ? sub : group;
  const category = LIST_CATEGORY[list];
  const listColor = (l: ListKey) => (l === 'task' ? t.accent : t.cat[LIST_CATEGORY[l]]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [actionsTask, setActionsTask] = useState<Task | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [schedule, setSchedule] = useState(false);
  const classCount = useAppStore((s) => s.blocks.filter((b) => !b.deletedAt).length);

  const counts = useMemo(() => {
    const c: Record<ListKey, number> = { todo: 0, project: 0, task: 0, shopping: 0, call: 0 };
    // Fuzuli öğeleri sayılmaz: şart değiller.
    for (const x of tasks) if (x.status === 'pending' && !isFuzuli(x) && !((x.ruleId || isClassTask(x)) && x.planDate !== today)) c[listOf(x)]++;
    return c;
  }, [tasks, today]);

  const { pending, fuzuli, done, archive, total } = useMemo(() => {
    const inCat = tasks.filter(
      // Derslerin yalnızca bugünkü kopyası; geçmişi ders programında.
      (x) => listOf(x) === list && !x.hiddenAt && (!isClassTask(x) || x.planDate === today),
    );
    // Sabit kuralın sadece bugünkü (veya devreden) kopyası listede görünür.
    const isOldRuleCopy = (x: Task) => !!x.ruleId && x.status !== 'pending' && x.planDate !== today;
    // Alınacaklar: gerekli olanlar listede, Fuzuli ayrı kartta
    const split = splitShopping(
      sortTasks(
        inCat.filter((x) => x.status === 'pending'),
        rules,
      ),
    );
    const pending = category === 'shopping' ? split.needed : [...split.needed, ...split.fuzuli];
    const fuzuli = category === 'shopping' ? split.fuzuli : [];
    // Tamamlanan proje ertesi gün listeden kendiliğinden kalkar; silinmez, arşivde durur.
    const isArchived = (x: Task) =>
      x.category === 'project' && x.status === 'done' && (!!x.hiddenAt || !x.completedAt || dayKey(new Date(x.completedAt)) < today);
    const archive =
      category === 'project'
        ? tasks.filter(isArchived).sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
        : [];
    const done = inCat
      .filter((x) => x.status === 'done' && !isOldRuleCopy(x) && !isArchived(x))
      .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
      .slice(0, 30);
    // Alınacaklar: bekleyenlerin tahmini toplamı (para birimine göre)
    const total: Record<string, number> = {};
    if (category === 'shopping') {
      for (const x of pending) if (x.price) total[x.currency ?? 'TRY'] = (total[x.currency ?? 'TRY'] ?? 0) + x.price;
    }
    return { pending, fuzuli, done, archive, total };
  }, [tasks, list, category, today, rules]);

  const openEdit = (x: Task) => {
    setEditing(x);
    setSheetOpen(true);
  };

  const renderItem = (x: Task) =>
    x.category === 'project' ? (
      <ProjectCard key={x.id} task={x} onOpenActions={setActionsTask} />
    ) : (
      <TaskItem
        key={x.id}
        task={x}
        onOpenActions={setActionsTask}
        showPlan={x.category !== 'shopping'}
        trailing={x.category === 'shopping' && !isFuzuli(x) ? <MoveChip task={x} toFuzuli /> : undefined}
      />
    );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + S.md }]}>
        {/* Başlık alt sekmenin adıyla aynı; hangi listede olunduğunu seçili sekme gösterir. */}
        <Text style={styles.title}>Listeler</Text>

        <Segmented
          fit
          value={group}
          onChange={setGroup}
          options={(['todo', 'project', 'tasks'] as const).map((g) => {
            const n = g === 'tasks' ? counts.call + counts.task + counts.shopping : counts[g];
            const color = g === 'tasks' ? t.accent : t.cat[g];
            return {
              value: g,
              label: `${g === 'tasks' ? 'Görev' : LIST_SHORT[g]}${n ? ` ${n}` : ''}`,
              color,
              icon: !tiny || g === group ? <CategoryIcon category={g === 'tasks' ? 'todo' : g} size={13} color={g === group ? color : t.textDim} /> : undefined,
            };
          })}
        />
        {group === 'tasks' ? (
          <Segmented
            fit
            style={styles.sub}
            value={sub}
            onChange={setSub}
            options={TASK_LISTS.map((l) => ({
              value: l,
              label: `${LIST_SHORT[l]}${counts[l] ? ` ${counts[l]}` : ''}`,
              color: listColor(l),
            }))}
          />
        ) : null}
        {group === 'todo' ? (
          <Segmented
            fit
            style={styles.sub}
            value={routineView}
            onChange={setRoutineView}
            options={[
              { value: 'mine', label: `Rutinlerim${routineCount ? ` ${routineCount}` : ''}`, color: t.cat.todo },
              { value: 'today', label: `Bugün${counts.todo ? ` ${counts.todo}` : ''}`, color: t.cat.todo },
            ]}
          />
        ) : null}

        {mine ? (
          <View style={styles.mine}>
            <MyRoutines
              onAdd={() => {
                setEditing(null);
                setSheetOpen(true);
              }}
            />
          </View>
        ) : null}

        {list === 'todo' && !mine ? (
          <Pressable
            onPress={() => setSchedule(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.schedule, pressed && { backgroundColor: t.surface2 }]}>
            <CapIcon size={20} color={t.course} />
            <Text style={styles.scheduleText}>Ders programı</Text>
            <Text style={styles.scheduleMeta}>{classCount ? `Haftada ${classCount} ders` : 'Dersleri ekle'}</Text>
          </Pressable>
        ) : null}

        {mine ? null : (<>
        <SectionTitle
          right={
            Object.keys(total).length ? (
              <Text style={styles.total}>
                ≈{' '}
                {Object.entries(total)
                  .map(([cur, sum]) => `${formatPrice(sum)} ${CURRENCY_SYMBOL[cur as keyof typeof CURRENCY_SYMBOL]}`)
                  .join(' · ')}
              </Text>
            ) : undefined
          }>
          {category === 'project' ? `Devam eden · ${pending.length}` : `Bekleyen · ${pending.length}`}
        </SectionTitle>
        {pending.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{EMPTY[list]}</Text>
          </View>
        ) : (
          <View style={styles.list}>{pending.map(renderItem)}</View>
        )}

        {list === 'shopping' ? <FuzuliCard items={fuzuli} onOpenActions={setActionsTask} /> : null}

        {list === 'todo' || list === 'call' ? <ScheduledRules category={category} /> : null}
        {list === 'todo' ? <WeeklyGoals /> : null}

        {done.length > 0 ? (
          <>
            <Pressable onPress={() => setShowDone((v) => !v)} accessibilityRole="button">
              <SectionTitle right={<Text style={styles.toggle}>{showDone ? 'Gizle' : 'Göster'}</Text>}>
                {`Tamamlananlar · ${done.length}`}
              </SectionTitle>
            </Pressable>
            {showDone ? <View style={styles.list}>{done.map(renderItem)}</View> : null}
          </>
        ) : null}

        {archive.length > 0 ? (
          <>
            <Pressable onPress={() => setShowArchive((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showArchive }}>
              <SectionTitle right={<Text style={styles.toggle}>{showArchive ? 'Gizle' : 'Göster'}</Text>}>
                {`Arşiv · ${archive.length}`}
              </SectionTitle>
            </Pressable>
            {showArchive ? <View style={styles.list}>{archive.map(renderItem)}</View> : null}
          </>
        ) : null}
        </>)}

      </ScrollView>

      <Fab
        onPress={() => {
          setEditing(null);
          setSheetOpen(true);
        }}
      />
      <TaskSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} initialCategory={category} initialList={list} editing={editing} />
      <ScheduleSheet visible={schedule} onClose={() => setSchedule(false)} />
      <TaskActions
        task={actionsTask}
        onClose={() => setActionsTask(null)}
        onEditFull={(x) => {
          setActionsTask(null);
          openEdit(x);
        }}
      />
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.screen },
    content: {
      paddingHorizontal: S.lg,
      paddingBottom: 120,
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
    },
    title: { color: t.text, ...t.type.display, marginBottom: S.lg },
    list: { gap: S.sm },
    sub: { marginTop: S.sm },
    mine: { marginTop: S.lg },
    schedule: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.md,
      minHeight: 52,
      marginTop: S.md,
      paddingHorizontal: S.md,
      borderRadius: t.r.md,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      ...t.panel(),
    },
    scheduleText: { flex: 1, color: t.text, fontSize: 15, fontWeight: '700' },
    scheduleMeta: { color: t.textDim, fontSize: 13 },
    empty: { padding: S.xl, borderRadius: t.r.lg, borderWidth: t.edge(1), borderStyle: 'dashed', borderColor: t.border },
    emptyText: { color: t.textDim, fontSize: 14, textAlign: 'center', lineHeight: 19 },
    toggle: { color: t.accentText, fontSize: 13, fontWeight: '700' },
    total: { color: t.text, fontSize: 13, fontWeight: '800' },
    hint: { color: t.textFaint, fontSize: 12, textAlign: 'center', marginTop: S.xl },
  });
