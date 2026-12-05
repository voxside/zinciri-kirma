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
import { addDays } from '@/lib/date';
import { ONCE, repeatOf, repeatProblem, type RepeatValue, ruleRepeat } from '@/lib/repeat';
import { haptic } from '@/lib/haptics';
import { randomUUID } from 'expo-crypto';
import { taskEvent } from '@/lib/ics';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import { ROUTINE_PICKS, TASK_PICKS } from '@/shared/quick-picks';
import {
  type Currency,
  CURRENCY_SYMBOL,
  type Level3,
  LIST_CATEGORY,
  LIST_SHORT,
  type ListKey,
  listOf,
  LISTS,
  type Task,
  type TaskCategory,
  type TaskFace,
} from '@/types/models';
import { TrashIcon } from './icons';
import { Switch } from './switch';
import { Chip, DatePicker, DurationPicker, MinuteInput, TimePicker } from './pickers';
import { IcsButton } from './ics-button';
import { QuickPicks } from './quick-picks';
import { RepeatPanel } from './repeat-panel';
import { CancelButton, SheetHeader, sheetTop } from './sheet-ui';
import { CategoryIcon, Segmented } from './ui';

interface Props {
  visible: boolean;
  onClose: () => void;
  initialCategory?: TaskCategory;
  /** Listeler ekranından: hangi sekmeden açıldı (Yapılacak = tekrarsız iş) */
  initialList?: ListKey;
  initialFace?: TaskFace;
  editing?: Task | null;
  /** Takvimden gelindiyse seçili gün (o güne planlanır) */
  initialDate?: string;
}

const LEVELS: { value: Level3; label: string }[] = [
  { value: 'low', label: 'Düşük' },
  { value: 'medium', label: 'Orta' },
  { value: 'high', label: 'Yüksek' },
];
const MINUTES = [2, 5, 15, 30, 60];
const EFFORT_HOURS = [1, 2, 4, 8, 16, 40];
const SPAN_DAYS = [1, 3, 5, 7, 14, 30];
const PLACEHOLDER: Record<ListKey, string> = {
  todo: 'Hangi rutin?',
  task: 'Ne yapılacak?',
  project: 'Proje ya da proje görevi başlığı',
  shopping: 'Ne alınacak?',
  call: 'Kim aranacak? (örn. Ahmet’i ara)',
};

const DAILY: RepeatValue = { ...ONCE, mode: '1' };
/** Yeni kaydın tekrarı: rutin hep tekrarlar, güne özel iş takvimden seçilen tek güne yazılır, arama bir kez olabilir. */
function newRepeat(l: ListKey, day: string | undefined, face: TaskFace, today: string): RepeatValue {
  if (day) return { ...ONCE, mode: 'dates', dates: [day] };
  if (l !== 'todo') return ONCE;
  return face === 'back' ? { ...ONCE, mode: 'dates', dates: [today] } : DAILY;
}

const num = (s: string) => {
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** Ekleme / düzenleme paneli — her kategori kendi alanlarını gösterir. */
export function TaskSheet({ visible, onClose, initialCategory = 'todo', initialList, initialFace = 'front', editing, initialDate }: Props) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const addTask = useAppStore((s) => s.addTask);
  const addRule = useAppStore((s) => s.addRule);
  const updateTask = useAppStore((s) => s.updateTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const today = useAppStore((s) => s.today);
  const updateRuleRepeat = useAppStore((s) => s.updateRuleRepeat);
  // Kullanıcının sabit görevi düzenleniyorsa tekrar günleri de değiştirilebilir.
  const rule = useAppStore((s) => (editing?.ruleId ? s.rules.find((r) => r.id === editing.ruleId && r.active) : undefined));

  const [list, setList] = useState<ListKey>(initialList ?? initialCategory);
  const category = LIST_CATEGORY[list];
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Level3>('medium');
  const [energy, setEnergy] = useState<Level3>('medium');
  const [minutes, setMinutes] = useState<number | undefined>();
  const [time, setTime] = useState<string | undefined>();
  const [face, setFace] = useState<TaskFace>('front');
  const [repeat, setRepeat] = useState<RepeatValue>(ONCE);
  const [forToday, setForToday] = useState(true);
  const [critical, setCritical] = useState(false);
  // Alınacaklar
  const [quantity, setQuantity] = useState('');
  const [dueDate, setDueDate] = useState<string | undefined>();
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<Currency>('TRY');
  const [notes, setNotes] = useState('');
  // Aranacaklar
  const [phone, setPhone] = useState('');
  // Projeler
  const [effortHours, setEffortHours] = useState('');
  const [spanDays, setSpanDays] = useState('');
  const [draftId] = useState(randomUUID);

  // Panel her açıldığında formu sıfırla (render sırasında durum ayarlama kalıbı).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      const e = editing;
      const l: ListKey = e ? listOf(e) : (initialList ?? initialCategory);
      const cat = LIST_CATEGORY[l];
      setList(l);
      setTitle(e?.title ?? '');
      setPriority(e?.priority ?? 'medium');
      setEnergy(e?.energyRequired ?? 'medium');
      setMinutes(e?.estMinutes);
      setTime(e?.dueTime);
      setFace(e?.face ?? initialFace);
      setRepeat(
        rule ? repeatOf(rule) : e ? ONCE : newRepeat(l, initialDate, initialFace, today),
      );
      setForToday(e ? e.planDate === today : cat === 'todo' || cat === 'call');
      setCritical(e?.isMinimum ?? false);
      setQuantity(e?.quantity ?? '');
      setDueDate(e?.dueDate);
      setPrice(e?.price != null ? String(e.price) : '');
      setCurrency(e?.currency ?? 'TRY');
      setNotes(e?.notes ?? '');
      setPhone(e?.contactPhone ?? '');
      setEffortHours(e?.effortMinutes ? String(+(e.effortMinutes / 60).toFixed(2)) : '');
      setSpanDays(e?.spanDays ? String(e.spanDays) : '');
    }
  }

  const changeList = (l: ListKey) => {
    const c = LIST_CATEGORY[l];
    setList(l);
    if (!editing) {
      setForToday(c === 'todo' || c === 'call');
      if (l !== list) setRepeat(newRepeat(l, initialDate, face, today));
    }
    if (c === 'project' && !dueDate) setDueDate(addDays(today, 7));
  };

  const isDaily = category === 'todo' || category === 'call';
  const repeating = isDaily && repeat.mode !== 'once';
  const needsRepeat = list === 'todo' && !editing && repeat.mode === 'once';
  const picks = editing ? null : list === 'todo' ? ROUTINE_PICKS : list === 'task' ? TASK_PICKS : null;
  const canSave = title.trim().length > 0 && !needsRepeat && !(repeating && repeatProblem(repeat));

  /** Formdaki güncel değerlerle (kaydetmeden) takvim olayı */
  const dueEvents = () => {
    const effort = num(effortHours);
    const e = taskEvent({
      id: editing?.id ?? draftId,
      title: title.trim(),
      category,
      dueDate,
      notes: notes.trim() || undefined,
      effortMinutes: category === 'project' && effort ? Math.round(effort * 60) : undefined,
      quantity: quantity.trim() || undefined,
      price: category === 'shopping' ? num(price) : undefined,
      currency,
    });
    return e ? [e] : [];
  };

  const resetForNext = () => {
    setTitle('');
    setQuantity('');
    setPrice('');
    setNotes('');
    setPhone('');
    setCritical(false);
  };

  const save = (keepOpen: boolean) => {
    if (!canSave) return;
    const cleanPhone = category === 'call' && phone.trim() ? phone.trim() : undefined;

    const days = ruleRepeat(repeat);
    if (!editing && repeating && days) {
      addRule({
        category,
        face,
        title: title.trim(),
        intervalDays: days.intervalDays,
        schedule: days.schedule,
        priority,
        energyRequired: energy,
        estMinutes: minutes,
        dueTime: time,
        contactPhone: cleanPhone,
        isMinimum: critical,
      });
    } else {
      const effort = num(effortHours);
      const span = num(spanDays);
      const fields: Partial<Task> & Pick<Task, 'category' | 'title'> = {
        category,
        title: title.trim(),
        priority,
        face: isDaily ? face : 'front',
        energyRequired: energy,
        estMinutes: isDaily ? minutes : undefined,
        dueTime: isDaily ? time : undefined,
        dueDate: category === 'shopping' || category === 'project' ? dueDate : undefined,
        quantity: category === 'shopping' && quantity.trim() ? quantity.trim() : undefined,
        price: category === 'shopping' ? num(price) : undefined,
        currency: category === 'shopping' && num(price) ? currency : undefined,
        notes: notes.trim() ? notes.trim() : undefined,
        contactPhone: cleanPhone,
        effortMinutes: category === 'project' && effort ? Math.round(effort * 60) : undefined,
        spanDays: category === 'project' && span ? Math.round(span) : undefined,
        progress: category === 'project' ? (editing?.progress ?? 0) : undefined,
        // Projeler zincire doğrudan sayılmaz ("Bugüne ekle" ile oturum eklenir).
        planDate: category === 'project' ? null : forToday ? today : null,
        isMinimum: isDaily ? critical : false,
      };
      if (editing) {
        updateTask(editing.id, fields);
        if (rule && days && JSON.stringify(days) !== JSON.stringify(ruleRepeat(repeatOf(rule)))) updateRuleRepeat(rule.id, days);
      } else addTask(fields);
    }
    haptic.complete();
    if (keepOpen) resetForNext();
    else onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat" />
        <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.lg }]}>
          <SheetHeader
            title={editing ? 'Düzenle' : 'Yeni'}
            onClose={onClose}
            right={
              editing ? (
                <Pressable
                  hitSlop={10}
                  accessibilityLabel="Sil"
                  onPress={() => {
                    deleteTask(editing.id);
                    haptic.tap();
                    onClose();
                  }}>
                  <TrashIcon size={20} color={t.danger} />
                </Pressable>
              ) : null
            }
          />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: S.lg, paddingBottom: S.sm, paddingTop: S.sm, paddingRight: S.sm }}>

            <Segmented
              fit
              value={list}
              onChange={changeList}
              options={LISTS.map((l) => ({
                value: l,
                label: LIST_SHORT[l],
                color: l === 'task' ? t.accent : t.cat[LIST_CATEGORY[l]],
                icon: l === list ? <CategoryIcon category={LIST_CATEGORY[l]} size={13} color={l === 'task' ? t.accent : t.cat[LIST_CATEGORY[l]]} /> : undefined,
              }))}
            />

            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder={PLACEHOLDER[list]}
              placeholderTextColor={t.textFaint}
              style={styles.input}
              autoFocus={!editing}
              returnKeyType="done"
              onSubmitEditing={() => save(!editing)}
              submitBehavior="submit"
            />

            {picks ? (
              <QuickPicks
                picks={picks}
                selected={title.trim()}
                onPick={(p) => {
                  if (p.list && p.list !== list) changeList(p.list);
                  setTitle(p.title);
                  if (p.minutes && !minutes) setMinutes(p.minutes);
                }}
              />
            ) : null}

            {/* ── Rutin & Aranacaklar ─────────────────────────── */}
            {category === 'call' ? (
              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="Telefon numarası (örn. +90 5xx xxx xx xx)"
                placeholderTextColor={t.textFaint}
                keyboardType="phone-pad"
                autoComplete="tel"
                style={[styles.input, styles.inputSmall]}
              />
            ) : null}

            {isDaily ? (
              <Field label="Yapacağım saat">
                <TimePicker value={time} onChange={setTime} />
              </Field>
            ) : null}

            {isDaily && (!editing || rule) ? (
              <Field label={category === 'call' ? 'Aranma sıklığı' : 'Tekrar ve günler'}>
                <RepeatPanel
                  key={`${editing?.id ?? initialDate ?? 'new'}-${list}`}
                  value={repeat}
                  onChange={setRepeat}
                  today={today}
                  allowOnce={!editing && (category === 'call' || list === 'task')}
                  anchor={rule?.anchorDate}
                />
                {repeating && !editing ? (
                  <Text style={styles.fieldHint}>📌 Sabit görev olur ve seçtiğin günlerde kendiliğinden gelir. Uzun basıp istediğin zaman düzenleyebilir ya da kaldırabilirsin.</Text>
                ) : null}
              </Field>
            ) : null}

            {/* ── Projeler ─────────────────────────────────────── */}
            {category === 'project' ? (
              <>
                <Field label="Tahmini süre (efor)">
                  <View style={styles.inline}>
                    <TextInput
                      value={effortHours}
                      onChangeText={setEffortHours}
                      placeholder="örn. 6"
                      placeholderTextColor={t.textFaint}
                      keyboardType="decimal-pad"
                      style={[styles.input, styles.inputSmall, styles.numInput]}
                    />
                    <Text style={styles.unit}>saat</Text>
                    <MinuteInput
                      value={num(effortHours) ? Math.round(num(effortHours)! * 60) : undefined}
                      onChange={(v) => setEffortHours(v ? String(+(v / 60).toFixed(2)) : '')}
                      max={1000 * 60}
                      label="Tahmini efor"
                    />
                  </View>
                  <View style={styles.chips}>
                    {EFFORT_HOURS.map((h) => (
                      <Chip key={h} label={`${h} sa`} active={num(effortHours) === h} onPress={() => setEffortHours(String(h))} />
                    ))}
                  </View>
                </Field>
                <Field label="Bitiş süresi (kaç güne yayılacak)">
                  <View style={styles.inline}>
                    <TextInput
                      value={spanDays}
                      onChangeText={setSpanDays}
                      placeholder="örn. 5"
                      placeholderTextColor={t.textFaint}
                      keyboardType="number-pad"
                      style={[styles.input, styles.inputSmall, styles.numInput]}
                    />
                    <Text style={styles.unit}>gün</Text>
                  </View>
                  <View style={styles.chips}>
                    {SPAN_DAYS.map((d) => (
                      <Chip
                        key={d}
                        label={`${d} gün`}
                        active={num(spanDays) === d}
                        onPress={() => {
                          setSpanDays(String(d));
                          if (!dueDate || dueDate < addDays(today, d)) setDueDate(addDays(today, d));
                        }}
                      />
                    ))}
                  </View>
                </Field>
                <Field label="Teslim tarihi (deadline)">
                  <DatePicker value={dueDate} onChange={setDueDate} today={today} label="Teslim tarihi" />
                  {dueDate ? <IcsButton name={title.trim() || 'Proje'} events={dueEvents} /> : null}
                </Field>
              </>
            ) : null}

            {/* ── Alınacaklar ─────────────────────────────────── */}
            {category === 'shopping' ? (
              <>
                <TextInput
                  value={quantity}
                  onChangeText={setQuantity}
                  placeholder="Miktar (isteğe bağlı) — örn. 2 lt"
                  placeholderTextColor={t.textFaint}
                  style={[styles.input, styles.inputSmall]}
                />
                <Field label="Hedef alınma tarihi">
                  <DatePicker value={dueDate} onChange={setDueDate} today={today} allowClear label="Hedef alınma tarihi" />
                  {dueDate ? <IcsButton name={title.trim() || 'Alınacak'} events={dueEvents} /> : null}
                </Field>
                <Field label="Fiyat">
                  <TextInput
                    value={price}
                    onChangeText={setPrice}
                    placeholder="Tahmini tutar"
                    placeholderTextColor={t.textFaint}
                    keyboardType="decimal-pad"
                    style={[styles.input, styles.inputSmall]}
                  />
                  <Segmented<Currency>
                    value={currency}
                    onChange={setCurrency}
                    options={(['TRY', 'USD', 'EUR'] as const).map((c) => ({
                      value: c,
                      label: `${CURRENCY_SYMBOL[c]} ${c}`,
                      color: t.accentText,
                    }))}
                  />
                </Field>
                <Field label="Notlar">
                  <TextInput
                    value={notes}
                    onChangeText={setNotes}
                    placeholder={'Hesap, taksit seçenekleri, mağaza karşılaştırması…\nörn. A mağaza 1.299 ₺ · 6 taksit 216 ₺'}
                    placeholderTextColor={t.textFaint}
                    multiline
                    textAlignVertical="top"
                    style={[styles.input, styles.inputSmall, styles.notes]}
                  />
                </Field>
              </>
            ) : null}

            {category !== 'shopping' && !(repeating && !editing) ? (
              <Field label="Açıklama">
                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="İsteğe bağlı ayrıntı"
                  placeholderTextColor={t.textFaint}
                  accessibilityLabel="Açıklama"
                  multiline
                  maxLength={4000}
                  textAlignVertical="top"
                  style={[styles.input, styles.inputSmall, styles.notes]}
                />
              </Field>
            ) : null}

            {/* ── Ortak ────────────────────────────────────────── */}
            <Field label="Öncelik">
              <Segmented value={priority} onChange={setPriority} options={LEVELS.map((l) => ({ ...l, color: t.prio[l.value] }))} />
            </Field>

            {category === 'todo' ? (
              <Field label="Gereken enerji">
                <Segmented value={energy} onChange={setEnergy} options={LEVELS.map((l) => ({ ...l, color: t.gold }))} />
              </Field>
            ) : null}

            {isDaily ? (
              <Field label="Tahmini süre">
                <DurationPicker value={minutes} onChange={setMinutes} presets={MINUTES} label="Tahmini süre" />
              </Field>
            ) : null}

            {isDaily ? (
              <ToggleRow
                label="Zincirin arka yüzü (güne özel)"
                hint="Halkanın arka yüzünde"
                value={face === 'back'}
                onChange={(v) => setFace(v ? 'back' : 'front')}
              />
            ) : null}
            {category !== 'project' && !repeating ? (
              <ToggleRow
                label="Bugünün halkasına ekle"
                hint="Kapalıysa zincire sayılmaz"
                value={forToday}
                onChange={setForToday}
              />
            ) : null}
            {isDaily ? (
              <ToggleRow
                label="★ Kritik görev"
                hint="Zor günde halkayı kurtarır"
                value={critical}
                onChange={(v) => {
                  setCritical(v);
                  if (v) setForToday(true);
                }}
              />
            ) : null}
          </ScrollView>

          <View style={styles.actions}>
            <CancelButton grow onPress={onClose} />
            {!editing ? (
              <Pressable
                disabled={!canSave}
                onPress={() => save(true)}
                style={[styles.btn, styles.btnGhost, !canSave && styles.btnDisabled]}>
                <Text style={styles.btnGhostText}>Ekle + yeni</Text>
              </Pressable>
            ) : null}
            <Pressable
              disabled={!canSave}
              onPress={() => save(false)}
              style={[styles.btn, styles.btnPrimary, !canSave && styles.btnDisabled]}>
              <Text style={styles.btnPrimaryText}>{editing ? 'Kaydet' : 'Ekle'}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={{ gap: S.sm }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

function ToggleRow({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleLabel}>{label}</Text>
        <Text style={styles.fieldHint}>{hint}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={(v) => {
          haptic.tap();
          onChange(v);
        }}
      />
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
      maxHeight: '94%',
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
      ...t.sheet(),
    },
    handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: t.round(3), backgroundColor: t.border, marginBottom: S.md },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    heading: { color: t.text, fontSize: 20, fontWeight: '800' },
    input: {
      backgroundColor: t.surface,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      color: t.text,
      fontSize: 18,
      fontWeight: '600',
      paddingHorizontal: S.lg,
      paddingVertical: 14,
      ...t.sunken(),
    },
    inputSmall: { fontSize: 15, paddingVertical: 11 },
    numInput: { width: 110 },
    notes: { minHeight: 96 },
    inline: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    unit: { color: t.textDim, fontSize: 14, fontWeight: '700' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    fieldLabel: { color: t.textDim, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
    fieldHint: { color: t.textFaint, fontSize: 12, lineHeight: 16 },
    toggleRow: { flexDirection: 'row', alignItems: 'center', gap: S.md },
    toggleLabel: { color: t.text, fontSize: 15, fontWeight: '700' },
    actions: { flexDirection: 'row', gap: S.sm, marginTop: S.md },
    btn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 16, borderRadius: t.r.md },
    btnPrimary: { backgroundColor: t.accent, ...t.raised(t.accentDeep) },
    btnPrimaryText: { color: t.onAccent, fontSize: 16, fontWeight: '800' },
    btnGhost: { backgroundColor: t.surface, borderWidth: t.edge(1), borderColor: t.border, ...t.panel() },
    btnGhostText: { color: t.text, fontSize: 16, fontWeight: '700' },
    btnDisabled: { opacity: 0.4 },
  });
