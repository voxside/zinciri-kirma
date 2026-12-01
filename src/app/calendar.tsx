// Kuşbakışı takvim: ay / hafta, renkli rozetler, zincir durumu ve seçilen günün planı.

import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChevronIcon, CheckIcon, CloseIcon } from '@/components/icons';
import { IcsButton } from '@/components/ics-button';
import { RuleSheet } from '@/components/rule-sheet';
import { MonthGrid } from '@/components/month-grid';
import { TaskSheet } from '@/components/task-sheet';
import { Segmented } from '@/components/ui';
import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { dayPlan, type DayPlan, type PlanItem, type PlanKind, useCalendarEvents } from '@/lib/calendar';
import { addDays, formatLongDate } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { dayFileName, itemEvents } from '@/lib/ics';
import type { IcsEvent } from '@/shared/ics';
import { monthLabel, monthOf, monthWeeks, weekOf } from '@/shared/calendar';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';

const KIND_LABEL: Record<PlanKind, string> = {
  routine: 'Rutin',
  class: 'Ders',
  project: 'Proje teslimi',
  shopping: 'Alınacak',
  call: 'Arama',
  event: 'Etkinlik',
};
const kindColor = (t: Theme, k: PlanKind) =>
  k === 'routine' ? t.cat.todo : k === 'class' ? t.course : k === 'event' ? t.accent : t.cat[k];

const CHAIN: Record<string, string> = {
  full: 'Zincir tamamlandı',
  saved: 'Zincir kurtarıldı',
  broken: 'Zincir kırıldı',
  frozen: 'Zincir donduruldu',
};

/** "30 Kasım – 6 Aralık 2026" / "7–13 Aralık 2026" */
function weekTitle(from: string, to: string): string {
  const n = (d: string) => Number(d.slice(8));
  const start = monthOf(from) === monthOf(to) ? `${n(from)}–` : `${n(from)} ${monthLabel(monthOf(from)).split(' ')[0]} – `;
  return `${start}${n(to)} ${monthLabel(monthOf(to))}`;
}

export default function CalendarScreen() {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const today = useAppStore((s) => s.today);
  const tasks = useAppStore((s) => s.tasks);
  const rules = useAppStore((s) => s.rules);
  const blocks = useAppStore((s) => s.blocks);
  const chainDays = useAppStore((s) => s.chainDays);
  const [view, setView] = useState<'month' | 'week'>('month');
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(monthOf(today));
  const [add, setAdd] = useState(false);
  const [ruleId, setRuleId] = useState<string | null>(null);
  const rule = rules.find((r) => r.id === ruleId && r.active);

  const weeks = useMemo(() => (view === 'month' ? monthWeeks(month) : [weekOf(selected)]), [view, month, selected]);
  const days = useMemo(() => weeks.flat(), [weeks]);
  const events = useCalendarEvents(addDays(days[0], -1), addDays(days[days.length - 1], 1));
  const plans = useMemo(() => {
    const src = { today, tasks, rules, blocks, chainDays, events };
    return new Map(days.map((d) => [d, dayPlan(d, src)]));
  }, [days, today, tasks, rules, blocks, chainDays, events]);
  const plan = plans.get(selected) ?? dayPlan(selected, { today, tasks, rules, blocks, chainDays, events });

  const look = (d: string) => {
    const p = plans.get(d);
    if (!p) return undefined;
    const kinds = [...new Set(p.items.map((i) => i.kind))];
    const allDone = d === today && p.items.length > 0 && p.items.every((i) => i.state === 'done' || i.kind === 'event');
    const ok = p.chain === 'full' || allDone;
    return {
      dots: kinds.map((k) => kindColor(t, k)),
      fill: ok ? t.cat.todo + '33' : p.chain === 'saved' ? t.silver + '55' : undefined,
      ring: ok ? t.cat.todo : p.chain === 'saved' ? t.silverDeep : p.chain === 'broken' ? t.danger + '88' : d === today ? t.accent : undefined,
      label: [p.chain && CHAIN[p.chain], p.items.length ? `${p.items.length} kayıt` : ''].filter(Boolean).join(', '),
    };
  };

  const pick = (d: string) => {
    setSelected(d);
    setMonth(monthOf(d));
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + S.md }]}>
        <View style={styles.headRow}>
          <Text style={styles.title}>Takvim</Text>
          {selected !== today || month !== monthOf(today) ? (
            <Pressable
              onPress={() => {
                haptic.tap();
                pick(today);
              }}
              accessibilityRole="button"
              style={styles.todayBtn}>
              <Text style={styles.todayText}>Bugün</Text>
            </Pressable>
          ) : null}
        </View>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'month', label: 'Ay', color: t.primary },
            { value: 'week', label: 'Hafta', color: t.primary },
          ]}
        />
        <MonthGrid
          month={month}
          today={today}
          onMonthChange={setMonth}
          onPress={pick}
          selected={selected}
          look={look}
          weeks={view === 'week' ? weeks : undefined}
          title={view === 'week' ? weekTitle(days[0], days[6]) : undefined}
          onStep={view === 'week' ? (dir) => pick(addDays(selected, dir * 7)) : undefined}
        />

        <View style={styles.legend}>
          {(Object.keys(KIND_LABEL) as PlanKind[]).map((k) => (
            <View key={k} style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: kindColor(t, k) }]} />
              <Text style={styles.legendText}>{KIND_LABEL[k]}</Text>
            </View>
          ))}
          <View style={styles.legendItem}>
            <View style={[styles.box, { borderColor: t.cat.todo, backgroundColor: t.cat.todo + '33' }]} />
            <Text style={styles.legendText}>Tamamlandı</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.box, { borderColor: t.danger + '88' }]} />
            <Text style={styles.legendText}>Kırıldı</Text>
          </View>
        </View>

        <DayDetail plan={plan} today={today} onRule={setRuleId} eventsOf={(i) => itemEvents(i, plan.day, { tasks, rules, blocks, events, today })} />
        {selected >= today ? (
          <Pressable
            onPress={() => {
              haptic.tap();
              setAdd(true);
            }}
            accessibilityRole="button"
            style={styles.add}>
            <Text style={styles.addText}>{selected === today ? 'Bugüne görev ekle' : 'Bu güne görev ekle'}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {rule ? <RuleSheet key={rule.id} rule={rule} onClose={() => setRuleId(null)} /> : null}
      <TaskSheet visible={add} onClose={() => setAdd(false)} initialDate={selected > today ? selected : undefined} />
    </View>
  );
}

function DayDetail({ plan, today, onRule, eventsOf }: { plan: DayPlan; today: string; onRule: (id: string) => void; eventsOf: (i: PlanItem) => IcsEvent[] }) {
  const styles = useStyles(makeStyles);
  const open = plan.items.filter((i) => i.state === 'pending');
  const status = plan.chain
    ? CHAIN[plan.chain]
    : plan.day === today
      ? plan.items.some((i) => i.state === 'pending' && i.kind !== 'event')
        ? 'Zincir bekliyor'
        : plan.items.length
          ? 'Zincir tamamlandı'
          : ''
      : '';
  return (
    <View style={styles.detail}>
      <Text style={styles.dayTitle}>{formatLongDate(plan.day)}</Text>
      {status ? <Text style={styles.status}>{status}</Text> : null}
      {plan.items.length === 0 ? (
        <Text style={styles.empty}>{plan.day < today ? 'Bu gün için kayıt yok.' : 'Bu güne planlanmış bir şey yok.'}</Text>
      ) : (
        plan.items.map((i) => (
          <View key={i.key} style={styles.line}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Row item={i} onRule={onRule} />
            </View>
            {plan.day >= today && i.state === 'pending' ? <IcsButton icon name={i.title} events={() => eventsOf(i)} /> : null}
          </View>
        ))
      )}
      {plan.day >= today && open.length > 1 ? <IcsButton name={dayFileName(plan.day)} label="Bu günü takvime aktar (.ics)" events={() => open.flatMap(eventsOf)} /> : null}
    </View>
  );
}

function Row({ item, onRule }: { item: PlanItem; onRule: (id: string) => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      disabled={!item.ruleId}
      onPress={() => {
        haptic.tap();
        if (item.ruleId) onRule(item.ruleId);
      }}
      accessibilityRole={item.ruleId ? 'button' : undefined}
      accessibilityHint={item.ruleId ? 'Dokun: günlerini düzenle veya kaldır' : undefined}
      style={[styles.row, { borderLeftColor: kindColor(t, item.kind) }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, item.state === 'done' && { color: t.textDim, textDecorationLine: 'line-through' }]}>{item.title}</Text>
        <Text style={styles.rowMeta}>{[item.time, KIND_LABEL[item.kind]].filter(Boolean).join(' · ')}</Text>
      </View>
      {item.state === 'done' ? (
        <CheckIcon size={16} color={t.cat.todo} />
      ) : item.state === 'missed' ? (
        <CloseIcon size={14} color={t.danger} />
      ) : item.ruleId ? (
        <ChevronIcon />
      ) : null}
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.screen },
    content: { paddingHorizontal: S.lg, paddingBottom: S.xxl, gap: S.md, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
    headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
    title: { color: t.text, ...t.type.display },
    todayBtn: { minHeight: 40, justifyContent: 'center', paddingHorizontal: S.lg, borderRadius: t.r.pill, backgroundColor: t.accent, ...t.raised(t.accentDeep) },
    todayText: { color: t.onAccent, fontSize: 14, fontWeight: '800' },
    legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: S.md, rowGap: 6 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    legendText: { color: t.textDim, fontSize: 13, fontWeight: '600' },
    dot: { width: 8, height: 8, borderRadius: t.round(4) },
    box: { width: 12, height: 12, borderRadius: t.round(4), borderWidth: t.edge(1.5), borderColor: t.border },
    line: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    detail: { gap: S.sm, paddingTop: S.sm },
    dayTitle: { color: t.text, fontSize: 18, fontWeight: '800' },
    status: { color: t.textDim, fontSize: 14, fontWeight: '700' },
    empty: { color: t.textDim, fontSize: 14, lineHeight: 20 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.sm,
      padding: S.md,
      borderRadius: t.r.md,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      borderLeftWidth: t.edge(4),
      ...t.panel(),
    },
    chevron: { color: t.textDim, fontSize: 20, fontWeight: '700' },
    rowTitle: { color: t.text, fontSize: 15, fontWeight: '700', lineHeight: 21 },
    rowMeta: { color: t.textDim, fontSize: 13, marginTop: 2 },
    add: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: t.r.md, borderWidth: t.edge(1.5), borderColor: t.accent },
    addText: { color: t.text, fontSize: 15, fontWeight: '800' },
  });
