// Haftalık ders programı: saat ızgarası, gün ayrıntısı, dönem, içe aktarma.

import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { classHours } from '@/lib/classes';
import { formatLongDate } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import {
  attendance,
  classRef,
  isBlockOn,
  parseSchedule,
  toMinutes,
  WEEK_ORDER,
  WEEKDAY_ABBR,
  WEEKDAY_LONG,
  weekdayOf,
} from '@/shared/schedule';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { ClassBlock } from '@/types/models';
import { ClassSheet } from './class-sheet';
import { CheckIcon, PlusIcon } from './icons';
import { Chip, DatePicker } from './pickers';
import { SheetHeader, sheetTop } from './sheet-ui';

const HOUR_H = 34;

export function ScheduleSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  if (!visible) return null;
  return <Schedule onClose={onClose} />;
}

function Schedule({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const today = useAppStore((s) => s.today);
  const allBlocks = useAppStore((s) => s.blocks);
  const todayWd = weekdayOf(today);

  const blocks = useMemo(
    () => allBlocks.filter((b) => !b.deletedAt).sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [allBlocks],
  );
  const [day, setDay] = useState(todayWd);
  const [edit, setEdit] = useState<{ block?: ClassBlock; weekday: number } | null>(null);
  const [panel, setPanel] = useState<'none' | 'term' | 'import'>('none');

  const first = blocks[0];
  const term = { from: first?.validFrom ?? today, until: first?.validUntil };
  const dayBlocks = blocks.filter((b) => b.weekday === day);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.flex}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat" />
        <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.md }]}>
          <SheetHeader
            title="Ders programı"
            onClose={onClose}
            right={
            <Pressable
              onPress={() => {
                haptic.tap();
                setEdit({ weekday: day });
              }}
              accessibilityRole="button"
              accessibilityLabel="Ders ekle"
              style={styles.addBtn}>
              <PlusIcon size={20} color={t.onAccent} />
            </Pressable>
            }
          />

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {blocks.length > 0 ? (
              <WeekGrid blocks={blocks} today={today} selected={day} onSelect={setDay} onOpen={(b) => setEdit({ block: b, weekday: b.weekday })} />
            ) : (
              <Text style={styles.empty}>
                Henüz ders yok. + ile tek tek ekle ya da “Metinden aktar” ile tüm haftayı bir kerede yapıştır.
              </Text>
            )}

            <View style={styles.chips}>
              <Chip
                label={term.until ? 'Dönem tarihleri' : 'Dönem bitişi ekle'}
                active={panel === 'term'}
                onPress={() => setPanel(panel === 'term' ? 'none' : 'term')}
              />
              <Chip
                label="Metinden aktar"
                active={panel === 'import'}
                onPress={() => setPanel(panel === 'import' ? 'none' : 'import')}
              />
            </View>
            {panel === 'term' ? <TermPanel from={term.from} until={term.until} empty={blocks.length === 0} /> : null}
            {panel === 'import' ? <ImportPanel term={term} onDone={() => setPanel('none')} /> : null}

            {blocks.length > 0 ? (
              <View style={{ gap: S.sm }}>
                <Text style={styles.dayTitle}>
                  {WEEKDAY_LONG[day]}
                  {day === todayWd ? ' · bugün' : ''}
                </Text>
                {dayBlocks.length === 0 ? <Text style={styles.none}>Bu gün ders yok.</Text> : null}
                {dayBlocks.map((b) => (
                  <ClassRow key={b.id} block={b} today={today} onEdit={() => setEdit({ block: b, weekday: b.weekday })} />
                ))}
              </View>
            ) : null}
          </ScrollView>
        </View>
        <ClassSheet target={edit} term={term} onClose={() => setEdit(null)} />
      </View>
    </Modal>
  );
}

function WeekGrid({
  blocks,
  today,
  selected,
  onSelect,
  onOpen,
}: {
  blocks: ClassBlock[];
  today: string;
  selected: number;
  onSelect: (d: number) => void;
  onOpen: (b: ClassBlock) => void;
}) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  // Hafta içi her zaman; hafta sonu yalnızca ders varsa.
  const days = WEEK_ORDER.filter((d) => (d >= 1 && d <= 5) || blocks.some((b) => b.weekday === d));
  const from = Math.floor(Math.min(...blocks.map((b) => toMinutes(b.startTime))) / 60);
  const to = Math.ceil(Math.max(...blocks.map((b) => toMinutes(b.endTime))) / 60);
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const todayWd = weekdayOf(today);

  return (
    <View style={styles.grid}>
      <View style={styles.gridHead}>
        <View style={styles.axis} />
        {days.map((d) => (
          <Pressable
            key={d}
            onPress={() => {
              haptic.tap();
              onSelect(d);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: d === selected }}
            accessibilityLabel={WEEKDAY_LONG[d]}
            style={[styles.dayHead, d === selected && { backgroundColor: t.primarySoft }]}>
            <Text style={[styles.dayHeadText, d === todayWd && { color: t.primary }]}>{WEEKDAY_ABBR[d]}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', height: (to - from) * HOUR_H + 8 }}>
        <View style={styles.axis}>
          {hours.map((h) => (
            <Text key={h} style={[styles.hour, { top: (h - from) * HOUR_H - 1 }]}>
              {String(h).padStart(2, '0')}
            </Text>
          ))}
        </View>
        {days.map((d) => (
          <View key={d} style={[styles.col, d === selected && { backgroundColor: t.primarySoft + '55' }]}>
            {hours.map((h) => (
              <View key={h} style={[styles.line, { top: (h - from) * HOUR_H + 6 }]} />
            ))}
            {layoutDay(blocks.filter((b) => b.weekday === d)).map(({ block: b, lane, lanes }) => {
              const top = ((toMinutes(b.startTime) - from * 60) / 60) * HOUR_H + 7;
              const height = ((toMinutes(b.endTime) - toMinutes(b.startTime)) / 60) * HOUR_H - 2;
              const ended = !!b.validUntil && b.validUntil < today;
              return (
                <Pressable
                  key={b.id}
                  onPress={() => {
                    haptic.tap();
                    onOpen(b);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${WEEKDAY_LONG[b.weekday]} ${classHours(b)} ${b.title}, düzenle`}
                  style={[
                    styles.cell,
                    { top, height: Math.max(16, height), left: `${(lane / lanes) * 100}%`, width: `${100 / lanes}%` },
                    ended && { opacity: 0.4 },
                  ]}>
                  <View style={styles.cellInner}>
                    <Text style={styles.cellText} numberOfLines={height > 44 ? 3 : 1}>
                      {/* sıfır genişlikli boşluk: kod parantezden bölünsün */}
                      {(b.code ?? b.title).replace('(', '​(')}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Çakışan dersleri yan yana yerleştirir. */
function layoutDay(list: ClassBlock[]) {
  const out: { block: ClassBlock; lane: number; lanes: number }[] = [];
  let group: typeof out = [];
  let groupEnd = '';
  const flush = () => {
    const lanes = Math.max(1, ...group.map((g) => g.lane + 1));
    group.forEach((g) => out.push({ ...g, lanes }));
    group = [];
  };
  for (const block of list) {
    if (group.length && block.startTime >= groupEnd) flush();
    let lane = 0;
    while (group.some((g) => g.lane === lane && g.block.endTime > block.startTime)) lane++;
    group.push({ block, lane, lanes: 1 });
    groupEnd = group.reduce((m, g) => (g.block.endTime > m ? g.block.endTime : m), '');
  }
  flush();
  return out;
}

function ClassRow({ block: b, today, onEdit }: { block: ClassBlock; today: string; onEdit: () => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const tasks = useAppStore((s) => s.tasks);
  const toggleTask = useAppStore((s) => s.toggleTask);
  const setCancelled = useAppStore((s) => s.setClassCancelled);
  const a = useMemo(() => attendance(tasks, b.id, today), [tasks, b.id, today]);
  const instance = isBlockOn(b, today)
    ? tasks.find((x) => x.sourceRef === classRef(b.id) && x.planDate === today)
    : undefined;
  const cancelled = instance?.status === 'skipped';
  const done = instance?.status === 'done';
  const total = a.attended + a.missed;

  return (
    <View style={styles.classRow}>
      <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={`${b.title} dersini düzenle`} style={{ gap: 3 }}>
        <Text style={styles.classTime}>{classHours(b)}</Text>
        <Text style={styles.classTitle}>{b.title}</Text>
        <Text style={styles.classMeta}>{[b.code, b.room, b.teacher].filter(Boolean).join(' · ')}</Text>
        {total + a.cancelled > 0 ? (
          <Text style={styles.classMeta}>
            Katıldın {a.attended}
            {total ? ` / ${total}` : ''}
            {a.cancelled ? ` · Ders yok ${a.cancelled}` : ''}
          </Text>
        ) : null}
        {b.validUntil && b.validUntil < today ? <Text style={styles.classMeta}>Dönemi bitti</Text> : null}
      </Pressable>
      {instance ? (
        <View style={styles.classActions}>
          {!cancelled ? (
            <Pressable
              onPress={() => {
                if (!toggleTask(instance.id)) haptic.tap();
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: done }}
              style={[styles.actBtn, done && { backgroundColor: t.course, borderColor: t.course }]}>
              <CheckIcon size={14} color={done ? t.bg : t.course} />
              <Text style={[styles.actText, done && { color: t.bg }]}>{done ? 'Katıldın' : 'Katıldım'}</Text>
            </Pressable>
          ) : null}
          {!done ? (
            <Pressable
              onPress={() => {
                haptic.tap();
                setCancelled(b.id, !cancelled);
              }}
              accessibilityRole="button"
              style={styles.actBtn}>
              <Text style={styles.actText}>{cancelled ? 'Ders yok · geri al' : 'Bugün ders yok'}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function TermPanel({ from, until, empty }: { from: string; until?: string; empty: boolean }) {
  const styles = useStyles(makeStyles);
  const today = useAppStore((s) => s.today);
  const setTerm = useAppStore((s) => s.setTerm);
  if (empty) return <Text style={styles.none}>Önce ders ekle; dönem tarihleri tüm derslere uygulanır.</Text>;
  const bad = !!until && until < from;
  return (
    <View style={styles.panel}>
      <Text style={styles.panelTitle}>Dönem başlangıcı</Text>
      <DatePicker value={from} today={today} onChange={(v) => v && setTerm(v, until)} />
      <Text style={styles.panelTitle}>Dönem bitişi</Text>
      <DatePicker value={until} today={today} allowClear onChange={(v) => setTerm(from, v)} />
      <Text style={styles.none}>
        {bad
          ? 'Bitiş başlangıçtan önce: bu hâliyle hiçbir ders görünmez.'
          : until
            ? `${formatLongDate(until)} sonrasında dersler görünmez.`
            : 'Bitiş boşsa dersler sürekli tekrar eder.'}
      </Text>
    </View>
  );
}

function ImportPanel({ term, onDone }: { term: { from: string; until?: string }; onDone: () => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const blocks = useAppStore((s) => s.blocks);
  const addClasses = useAppStore((s) => s.addClasses);
  const [text, setText] = useState('');
  const { classes, errors } = useMemo(() => parseSchedule(text), [text]);
  // Aynı metni ikinci kez yapıştırmak çift ders oluşturmasın.
  const fresh = classes.filter(
    (c) =>
      !blocks.some(
        (b) =>
          !b.deletedAt &&
          b.weekday === c.weekday &&
          b.startTime === c.startTime &&
          b.endTime === c.endTime &&
          (b.code ?? b.title) === (c.code ?? c.title),
      ),
  );
  const dup = classes.length - fresh.length;

  return (
    <View style={styles.panel}>
      <Text style={styles.none}>Her satıra bir ders: Gün Saat-Saat Kod Ders adı | Salon | Dersi veren</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        textAlignVertical="top"
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={'Pazartesi 09:00-13:00 ABC101 Örnek Ders | E007 | Dr. Ad Soyad'}
        placeholderTextColor={t.textFaint}
        accessibilityLabel="Ders programı metni"
        style={styles.importInput}
      />
      {errors.map((e) => (
        <Text key={e} style={styles.importError}>
          {e}
        </Text>
      ))}
      {dup > 0 ? <Text style={styles.none}>{dup} ders zaten programda, atlanacak.</Text> : null}
      <Pressable
        disabled={fresh.length === 0}
        onPress={() => {
          addClasses(fresh.map((c) => ({ ...c, validFrom: term.from, validUntil: term.until })));
          haptic.complete();
          onDone();
        }}
        accessibilityRole="button"
        style={[styles.importBtn, fresh.length === 0 && { opacity: 0.4 }]}>
        <Text style={styles.importBtnText}>{fresh.length ? `${fresh.length} dersi ekle` : 'Eklenecek ders yok'}</Text>
      </Pressable>
    </View>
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
      paddingHorizontal: S.lg,
      paddingTop: S.sm,
      gap: S.md,
      height: '92%',
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
    },
    handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: t.round(3), backgroundColor: t.border },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    heading: { color: t.text, fontSize: 22, fontWeight: '800' },
    addBtn: {
      width: 44,
      height: 44,
      borderRadius: t.round(22),
      backgroundColor: t.accent,
      alignItems: 'center',
      justifyContent: 'center',
      ...t.raised(t.accentDeep),
    },
    content: { gap: S.lg, paddingBottom: S.lg, paddingRight: 2 },
    empty: { color: t.textDim, fontSize: 14, lineHeight: 20, paddingVertical: S.lg, textAlign: 'center' },
    grid: {
      backgroundColor: t.surface,
      borderRadius: t.r.lg,
      borderWidth: t.edge(1),
      borderColor: t.border,
      padding: S.sm,
      overflow: 'hidden',
      ...t.panel(),
    },
    gridHead: { flexDirection: 'row', marginBottom: 4 },
    axis: { width: 22 },
    hour: { position: 'absolute', color: t.textDim, fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
    dayHead: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 36, borderRadius: t.r.sm },
    dayHeadText: { color: t.text, fontSize: 12, fontWeight: '800' },
    col: { flex: 1, borderRadius: t.r.sm },
    line: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: t.border },
    cell: { position: 'absolute', paddingHorizontal: 1 },
    cellInner: {
      flex: 1,
      borderRadius: t.round(6),
      backgroundColor: t.courseSoft,
      borderWidth: t.edge(1),
      borderColor: t.course,
      paddingHorizontal: 3,
      paddingVertical: 3,
      overflow: 'hidden',
    },
    cellText: { color: t.course, fontSize: 11, fontWeight: '800', lineHeight: 12 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    panel: {
      gap: S.md,
      padding: S.md,
      borderRadius: t.r.lg,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      ...t.panel(),
    },
    panelTitle: { color: t.textDim, fontSize: 13, fontWeight: '700' },
    none: { color: t.textDim, fontSize: 13, lineHeight: 18 },
    importInput: {
      minHeight: 120,
      color: t.text,
      backgroundColor: t.bg,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      padding: S.md,
      fontSize: 16,
      lineHeight: 22,
    },
    importError: { color: t.danger, fontSize: 13 },
    importBtn: { alignItems: 'center', paddingVertical: 14, borderRadius: t.r.md, backgroundColor: t.accent, ...t.raised(t.accentDeep) },
    importBtnText: { color: t.onAccent, fontSize: 15, fontWeight: '800' },
    dayTitle: { color: t.text, fontSize: 16, fontWeight: '800' },
    classRow: {
      gap: S.md,
      padding: S.md,
      borderRadius: t.r.md,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      borderLeftWidth: t.edge(4),
      borderLeftColor: t.course,
      ...t.panel(),
    },
    classTime: { color: t.course, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
    classTitle: { color: t.text, fontSize: 16, fontWeight: '700' },
    classMeta: { color: t.textDim, fontSize: 13, lineHeight: 18 },
    classActions: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    actBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: t.r.pill,
      borderWidth: t.edge(1.5),
      borderColor: t.border,
    },
    actText: { color: t.text, fontSize: 13, fontWeight: '700' },
  });
