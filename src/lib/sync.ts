// Yerel öncelikli senkronizasyon: uygulama her zaman yerel veriyle çalışır,
// oturum açıksa değişiklikler arka planda Supabase'e gider ve oradan gelir.
//
// Kurallar
// - Çekme (pull): sunucudaki synced_at > son imleç olan satırlar.
// - Gönderme (push): yerelde updatedAt > son gönderim anı olan satırlar (upsert).
// - Çakışma: updatedAt'i daha yeni olan kazanır (son yazan kazanır).
// - Silme: yerelde hemen kaldırılır, sunucuda deleted_at ile işaretlenir.
// - Sabit kural ('family_call') iki cihazda ayrı oluşturulduysa sunucudaki benimsenir.

import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';

import { isTimeTraveling } from '@/lib/app-time';
import { addDays, dayKey, dayStamp } from '@/lib/date';
import { classInstanceId, ruleInstanceId } from '@/lib/ids';
import { supabase } from '@/lib/supabase';
import { parseRuleSchedule } from '@/shared/day-plan';
import { joinAccount } from '@/shared/account-merge';
import { hasNewer, mergeSettings, mvdDays, parseSettings, pruneSettings } from '@/shared/settings';
import { setPastGate, useAppStore } from '@/store/app-store';
import { useSettings } from '@/store/settings-store';
import type { ChainDay, ClassBlock, Interest, InterestItem, InterestSession, Note, RecurringRule, Task } from '@/types/models';

type Row = Record<string, unknown>;
const undef = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);
const nul = <T>(v: T | undefined): T | null => (v === undefined ? null : v);

// ── Eşleme: yerel (camelCase) ↔ Postgres (snake_case) ─────────────────────
function taskToRow(t: Task, userId: string): Row {
  return {
    id: t.id,
    user_id: userId,
    category: t.category,
    face: t.face,
    title: t.title,
    notes: nul(t.notes),
    priority: t.priority,
    energy_required: t.energyRequired,
    est_minutes: nul(t.estMinutes),
    due_date: nul(t.dueDate),
    due_time: nul(t.dueTime),
    status: t.status,
    quantity: nul(t.quantity),
    price: nul(t.price),
    currency: nul(t.currency),
    contact_name: nul(t.contactName),
    contact_phone: nul(t.contactPhone),
    effort_minutes: nul(t.effortMinutes),
    span_days: nul(t.spanDays),
    progress: nul(t.progress),
    source: t.source,
    source_ref: nul(t.sourceRef),
    plan_date: t.planDate,
    is_minimum: t.isMinimum,
    rule_id: nul(t.ruleId),
    skill_task_id: nul(t.skillTaskId),
    ingest_id: nul(t.ingestId),
    needs_review: !!t.needsReview,
    hidden_at: nul(t.hiddenAt),
    completed_at: nul(t.completedAt),
    created_at: t.createdAt,
    updated_at: t.updatedAt,
  };
}

function rowToTask(r: Row): Task {
  return {
    id: r.id as string,
    category: r.category as Task['category'],
    face: r.face as Task['face'],
    title: r.title as string,
    notes: undef(r.notes as string | null),
    priority: r.priority as Task['priority'],
    energyRequired: r.energy_required as Task['energyRequired'],
    estMinutes: undef(r.est_minutes as number | null),
    dueDate: undef(r.due_date as string | null),
    // Postgres time "HH:MM:SS" döner → "HH:MM"
    dueTime: undef((r.due_time as string | null)?.slice(0, 5) ?? null),
    status: r.status as Task['status'],
    quantity: undef(r.quantity as string | null),
    price: r.price == null ? undefined : Number(r.price),
    currency: undef(r.currency as Task['currency'] | null),
    contactName: undef(r.contact_name as string | null),
    contactPhone: undef(r.contact_phone as string | null),
    effortMinutes: undef(r.effort_minutes as number | null),
    spanDays: undef(r.span_days as number | null),
    progress: undef(r.progress as number | null),
    source: r.source as Task['source'],
    sourceRef: undef(r.source_ref as string | null),
    planDate: (r.plan_date as string | null) ?? null,
    isMinimum: !!r.is_minimum,
    ruleId: undef(r.rule_id as string | null),
    skillTaskId: undef(r.skill_task_id as string | null),
    ingestId: undef(r.ingest_id as string | null),
    needsReview: !!r.needs_review,
    hiddenAt: undef(r.hidden_at as string | null),
    completedAt: undef(r.completed_at as string | null),
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
  };
}

function ruleToRow(r: RecurringRule, userId: string): Row {
  return {
    id: r.id,
    user_id: userId,
    system_key: nul(r.systemKey),
    category: r.category,
    face: r.face,
    title: r.title,
    interval_days: r.intervalDays,
    ...(r.schedule !== undefined ? { schedule: r.schedule } : {}),
    anchor_date: r.anchorDate,
    pin_order: nul(r.pinOrder),
    is_locked: r.isLocked,
    counts_for_chain: r.countsForChain,
    active: r.active,
    priority: r.priority,
    energy_required: r.energyRequired,
    est_minutes: nul(r.estMinutes),
    due_time: nul(r.dueTime),
    contact_phone: nul(r.contactPhone),
    is_minimum: r.isMinimum,
    updated_at: r.updatedAt,
  };
}

function rowToRule(r: Row): RecurringRule {
  return {
    id: r.id as string,
    systemKey: undef(r.system_key as string | null),
    category: r.category as RecurringRule['category'],
    face: r.face as RecurringRule['face'],
    title: r.title as string,
    intervalDays: (r.interval_days as RecurringRule['intervalDays']) ?? 1,
    ...(r.schedule ? { schedule: parseRuleSchedule(r.schedule) } : {}),
    anchorDate: r.anchor_date as string,
    pinOrder: undef(r.pin_order as number | null),
    isLocked: !!r.is_locked,
    countsForChain: !!r.counts_for_chain,
    active: !!r.active,
    priority: r.priority as RecurringRule['priority'],
    energyRequired: r.energy_required as RecurringRule['energyRequired'],
    estMinutes: undef(r.est_minutes as number | null),
    dueTime: undef((r.due_time as string | null)?.slice(0, 5) ?? null),
    contactPhone: undef(r.contact_phone as string | null),
    isMinimum: !!r.is_minimum,
    updatedAt: r.updated_at as string,
  };
}

function dayToRow(d: ChainDay, userId: string): Row {
  return {
    user_id: userId,
    day: d.day,
    status: d.status,
    target_points: d.targetPoints,
    earned_points: d.earnedPoints,
    mvd_mode: d.mvdMode,
    snapshot: d.snapshot,
    closed_at: nul(d.closedAt),
    updated_at: d.updatedAt,
  };
}

function rowToDay(r: Row): ChainDay {
  return {
    day: r.day as string,
    status: r.status as ChainDay['status'],
    targetPoints: r.target_points as number,
    earnedPoints: r.earned_points as number,
    mvdMode: !!r.mvd_mode,
    snapshot: (r.snapshot as ChainDay['snapshot']) ?? { done: [], missed: [] },
    closedAt: undef(r.closed_at as string | null),
    updatedAt: r.updated_at as string,
  };
}

function blockToRow(b: ClassBlock, userId: string): Row {
  return {
    id: b.id,
    user_id: userId,
    kind: 'class',
    weekday: b.weekday,
    start_time: b.startTime,
    end_time: b.endTime,
    label: b.title,
    code: nul(b.code),
    room: nul(b.room),
    teacher: nul(b.teacher),
    valid_from: b.validFrom,
    valid_until: nul(b.validUntil),
    updated_at: b.updatedAt,
    deleted_at: nul(b.deletedAt),
  };
}

function rowToBlock(r: Row): ClassBlock {
  return {
    id: r.id as string,
    weekday: r.weekday as number,
    startTime: (r.start_time as string).slice(0, 5),
    endTime: (r.end_time as string).slice(0, 5),
    title: (r.label as string | null) ?? 'Ders',
    code: undef(r.code as string | null),
    room: undef(r.room as string | null),
    teacher: undef(r.teacher as string | null),
    validFrom: r.valid_from as string,
    validUntil: undef(r.valid_until as string | null),
    updatedAt: r.updated_at as string,
    deletedAt: undef(r.deleted_at as string | null),
  };
}

function noteToRow(n: Note, userId: string): Row {
  return {
    id: n.id,
    user_id: userId,
    kind: 'note',
    title: n.title,
    content: n.content,
    pinned: n.pinned,
    created_at: n.createdAt,
    updated_at: n.updatedAt,
    deleted_at: nul(n.deletedAt),
  };
}

function rowToNote(r: Row): Note {
  return {
    id: r.id as string,
    title: r.title as string,
    content: r.content as string,
    pinned: !!r.pinned,
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
    deletedAt: undef(r.deleted_at as string | null),
  };
}

/** Zaman damgaları farklı biçimde gelebilir (Z / +00:00); metin değil an olarak karşılaştır. */
const newer = (a: string, b: string) => Date.parse(a) > Date.parse(b);
/** Gerçek saatten 10 dk'dan ileri damga: ancak Zaman Testinden sızmış olabilir (saat farkı payı bırakılır). */
const fromFuture = (iso: string) => Date.parse(iso) > Date.now() + 10 * 60_000;
const DAY_RANK: Record<string, number> = { full: 3, saved: 2, frozen: 2, broken: 1 };

// ── Durum (arayüz için) ────────────────────────────────────────────────────
export type SyncStatus = 'off' | 'signed_out' | 'idle' | 'syncing' | 'paused' | 'error';
export const useSyncStatus = create<{
  status: SyncStatus;
  email?: string;
  lastSyncedAt?: string;
  error?: string;
  /** Senkron çalışıyor ama bir bölümü eksik (örn. ders programı tablosu güncel değil). */
  note?: string;
}>(() => ({ status: supabase ? 'signed_out' : 'off' }));

// ── Çekme ──────────────────────────────────────────────────────────────────
const PAGE = 1000;

async function pullTable(table: string, cursor: string): Promise<Row[]> {
  const out: Row[] = [];
  let from = cursor;
  for (;;) {
    const { data, error } = await supabase!
      .from(table)
      .select('*')
      .gt('synced_at', from)
      .order('synced_at', { ascending: true })
      .limit(PAGE);
    if (error) throw error;
    out.push(...(data as Row[]));
    if (!data || data.length < PAGE) break;
    from = data[data.length - 1].synced_at as string;
  }
  return out;
}

function maxCursor(cursor: string | null, ...sets: Row[][]): string | null {
  let c = cursor;
  for (const rows of sets) for (const r of rows) if (!c || (r.synced_at as string) > c) c = r.synced_at as string;
  return c;
}

function applyPull(remoteTasks: Row[], remoteRules: Row[], remoteDays: Row[]) {
  const s = useAppStore.getState();
  let rules = [...s.rules];
  let tasks = [...s.tasks];
  // Sadece gerçekten değişiklik varsa store'a yaz (yoksa senkron döngüsü tetiklenir).
  let changed = false;

  // 1) Kurallar (+ sistem kuralını benimseme)
  for (const row of remoteRules) {
    if (row.deleted_at) {
      if (rules.some((r) => r.id === row.id)) changed = true;
      rules = rules.filter((r) => r.id !== row.id);
      continue;
    }
    const incoming = rowToRule(row);
    if (fromFuture(incoming.updatedAt)) continue;
    const twin = incoming.systemKey
      ? rules.find((r) => r.systemKey === incoming.systemKey && r.id !== incoming.id)
      : undefined;
    if (twin) {
      // Bu cihazın kuralını sunucudakiyle değiştir; günlük kopyaları yeni kimliğe taşı.
      changed = true;
      rules = rules.filter((r) => r.id !== twin.id);
      tasks = tasks.map((t) =>
        t.ruleId === twin.id
          ? { ...t, ruleId: incoming.id, id: t.planDate ? ruleInstanceId(incoming.id, t.planDate) : t.id }
          : t,
      );
    }
    const i = rules.findIndex((r) => r.id === incoming.id);
    if (i < 0) {
      rules.push(incoming);
      changed = true;
    } else if (newer(incoming.updatedAt, rules[i].updatedAt)) {
      rules[i] = incoming;
      changed = true;
    }
  }

  // 2) Görevler
  const pendingDeletes = new Set(s.pendingDeletes);
  const map = new Map(tasks.map((t) => [t.id, t]));
  for (const row of remoteTasks) {
    const id = row.id as string;
    if (row.deleted_at) {
      if (map.delete(id)) changed = true;
      continue;
    }
    if (pendingDeletes.has(id)) continue;
    const incoming = rowToTask(row);
    if (fromFuture(incoming.updatedAt)) continue; // simülasyondan sızmış
    const cur = map.get(id);
    if (!cur || newer(incoming.updatedAt, cur.updatedAt)) {
      map.set(id, incoming);
      changed = true;
    }
  }

  // 3) Zincir günleri
  const chainDays = { ...s.chainDays };
  const realToday = dayKey(new Date());
  for (const row of remoteDays) {
    const d = rowToDay(row);
    // Gelecek gün ya da gelecek damgası: başka cihazın Zaman Testinden sızmış kapanış, gerçek zinciri kırmasın.
    if (d.day > realToday || fromFuture(d.updatedAt)) continue;
    // Sunucuya gün bitmeden yazılmış kapanış gerçek olamaz (eski sürümün Zaman Testinden kalmış): tarihi geçse de yok sayılır.
    const saved = Date.parse(row.synced_at as string);
    if (saved < Date.parse(dayStamp(addDays(d.day, 1))) - 10 * 60_000) continue;
    const cur = chainDays[d.day];
    // Aynı günü iki cihaz da kapattıysa damgalar eşittir: daha iyi durum, sonra daha çok iş kaydeden kapanış doğrudur.
    const rank = (x: ChainDay) => DAY_RANK[x.status] ?? 0;
    const tie = cur && Date.parse(d.updatedAt) === Date.parse(cur.updatedAt) && (rank(d) > rank(cur) || (rank(d) === rank(cur) && d.earnedPoints > cur.earnedPoints));
    if (!cur || tie || newer(d.updatedAt, cur.updatedAt)) {
      chainDays[d.day] = d;
      changed = true;
    }
  }

  if (changed) useAppStore.getState().setSyncState({ rules, tasks: [...map.values()], chainDays });
}

// ── Gönderme ───────────────────────────────────────────────────────────────
/** Eşitleme sürerken Zaman Testi başladı: yazma durdurulur (hata değil). */
class SimPause extends Error {}
const guardSim = () => {
  if (isTimeTraveling()) throw new SimPause('Zaman simülasyonu açık');
};

async function upsertChunks(table: string, rows: Row[], onConflict: string) {
  for (let i = 0; i < rows.length; i += 500) {
    // Her yazmadan hemen önce: turun başında gerçek saatteyken arada simülasyon başlamış olabilir.
    guardSim();
    const { error } = await supabase!.from(table).upsert(rows.slice(i, i + 500), { onConflict });
    if (error) throw error;
  }
}

async function push(userId: string, startedAt: string) {
  guardSim();
  const s = useAppStore.getState();
  const since = s.lastPushAt;
  const dirty = <T extends { updatedAt: string }>(xs: T[]) => xs.filter((x) => !fromFuture(x.updatedAt) && (!since || newer(x.updatedAt, since)));

  // Sıra önemli: görevler kurallara referans verir.
  await upsertChunks('recurring_rules', dirty(s.rules).map((r) => ruleToRow(r, userId)), 'id');
  // Otomatik üretilen kopyanın damgası gece yarısıdır; sonradan üretildiyse createdAt ile yakalanır.
  // Geleceğe damgalı satır yalnızca simülasyondan kalmış olabilir: gönderilmez.
  const dirtyTasks = s.tasks.filter((t) => !fromFuture(t.updatedAt) && (!since || newer(t.updatedAt, since) || newer(t.createdAt, since)));
  // Gerçekte yalnızca dünden eski günler kapanır; bugün ve sonrası simülasyon kapanışıdır.
  const realToday = dayKey(new Date());
  const dirtyDays = Object.values(s.chainDays).filter(
    (d) => d.day < realToday && !fromFuture(d.updatedAt) && (!since || newer(d.updatedAt, since) || (!!d.closedAt && newer(d.closedAt, since))),
  );
  await upsertChunks('tasks', dirtyTasks.map((t) => taskToRow(t, userId)), 'id');
  await upsertChunks('chain_days', dirtyDays.map((d) => dayToRow(d, userId)), 'user_id,day');

  const deletes = s.pendingDeletes;
  if (deletes.length) {
    guardSim();
    const { error } = await supabase!
      .from('tasks')
      .update({ deleted_at: startedAt, updated_at: startedAt })
      .in('id', deletes);
    if (error) throw error;
  }

  const after = useAppStore.getState();
  after.setSyncState(
    deletes.length
      ? { lastPushAt: startedAt, pendingDeletes: after.pendingDeletes.filter((id) => !deletes.includes(id)) }
      : { lastPushAt: startedAt },
  );
}

// ── Ders programı ──────────────────────────────────────────────────────────
/** Ayrı imleçle; hata verirse (tablo güncel değilse) görev senkronu etkilenmez. Dönen metin: uyarı. */
async function syncBlocks(userId: string, startedAt: string): Promise<string | undefined> {
  try {
    const cursor = useAppStore.getState().blocksCursor;
    const rows = await pullTable('weekly_blocks', cursor ?? '1970-01-01T00:00:00Z');
    const s = useAppStore.getState();
    const map = new Map(s.blocks.map((b) => [b.id, b]));
    let changed = false;
    for (const row of rows) {
      if (row.kind !== 'class') continue;
      const incoming = rowToBlock(row);
      const cur = map.get(incoming.id);
      if (!cur || newer(incoming.updatedAt, cur.updatedAt)) {
        map.set(incoming.id, incoming);
        changed = true;
      }
    }
    if (changed) {
      s.setSyncState({ blocks: [...map.values()] });
      useAppStore.getState().rollover(); // bugünün ders kopyaları hemen oluşsun
    }
    const st = useAppStore.getState();
    const dirty = st.blocks.filter((b) => !st.blocksPushAt || newer(b.updatedAt, st.blocksPushAt));
    await upsertChunks('weekly_blocks', dirty.map((b) => blockToRow(b, userId)), 'id');
    useAppStore.getState().setSyncState({ blocksCursor: maxCursor(cursor, rows), blocksPushAt: startedAt });
    return undefined;
  } catch {
    return 'Ders programı henüz buluta yedeklenemiyor; bu cihazda saklanıyor.';
  }
}

// ── Not defteri ────────────────────────────────────────────────────────────
async function syncNotes(userId: string, startedAt: string): Promise<string | undefined> {
  try {
    const cursor = useAppStore.getState().notesCursor;
    const rows = await pullTable('memory_items', cursor ?? '1970-01-01T00:00:00Z');
    const s = useAppStore.getState();
    const map = new Map(s.notes.map((n) => [n.id, n]));
    let changed = false;
    for (const row of rows) {
      if (row.kind !== 'note') continue;
      const incoming = rowToNote(row);
      const cur = map.get(incoming.id);
      if (!cur || newer(incoming.updatedAt, cur.updatedAt)) {
        map.set(incoming.id, incoming);
        changed = true;
      }
    }
    if (changed) s.setSyncState({ notes: [...map.values()] });
    const st = useAppStore.getState();
    const dirty = st.notes.filter((n) => !st.notesPushAt || newer(n.updatedAt, st.notesPushAt));
    await upsertChunks('memory_items', dirty.map((n) => noteToRow(n, userId)), 'id');
    useAppStore.getState().setSyncState({ notesCursor: maxCursor(cursor, rows), notesPushAt: startedAt });
    return undefined;
  } catch {
    return 'Notlar henüz buluta yedeklenemiyor; bu cihazda saklanıyor.';
  }
}

// ── İlgi alanları ──────────────────────────────────────────────────────────
interface Synced {
  id: string;
  updatedAt: string;
}

/** Kendi imleciyle tek bir koleksiyonu eşitler (çek → birleştir → gönder; silinenler deletedAt ile durur). */
async function syncCollection<T extends Synced>(
  table: string,
  startedAt: string,
  get: () => T[],
  put: (rows: T[]) => void,
  fromRow: (r: Row) => T | null,
  toRow: (x: T) => Row,
) {
  const at = useAppStore.getState().extraSync[table] ?? { cursor: null, pushAt: null };
  const rows = await pullTable(table, at.cursor ?? '1970-01-01T00:00:00Z');
  const map = new Map(get().map((x) => [x.id, x]));
  let changed = false;
  for (const row of rows) {
    const incoming = fromRow(row);
    if (!incoming) continue;
    const cur = map.get(incoming.id);
    if (!cur || newer(incoming.updatedAt, cur.updatedAt)) {
      map.set(incoming.id, incoming);
      changed = true;
    }
  }
  if (changed) put([...map.values()]);
  const dirty = get().filter((x) => !at.pushAt || newer(x.updatedAt, at.pushAt));
  await upsertChunks(table, dirty.map(toRow), 'id');
  const now = useAppStore.getState();
  now.setSyncState({ extraSync: { ...now.extraSync, [table]: { cursor: maxCursor(at.cursor, rows), pushAt: startedAt } } });
}

const stamps = (r: Row) => ({
  createdAt: r.created_at as string,
  updatedAt: r.updated_at as string,
  deletedAt: undef(r.deleted_at as string | null),
});
const stampRow = (x: { createdAt: string; updatedAt: string; deletedAt?: string }): Row => ({
  created_at: x.createdAt,
  updated_at: x.updatedAt,
  deleted_at: nul(x.deletedAt),
});

async function syncInterests(userId: string, startedAt: string): Promise<string | undefined> {
  try {
    const s = useAppStore.getState;
    // Sıra önemli: kayıtlar ve süreler ilgi alanına referans verir.
    await syncCollection<Interest>(
      'skill_hubs',
      startedAt,
      () => s().interests,
      (interests) => s().setSyncState({ interests }),
      (r) => ({
        id: r.id as string,
        name: r.name as string,
        category: (r.category as string | null) ?? '',
        vision: (r.vision as string | null) ?? '',
        startDay: (r.start_day as string | null) ?? (r.created_at as string).slice(0, 10),
        targets: Array.isArray(r.targets) ? (r.targets as Interest['targets']) : [],
        ...stamps(r),
      }),
      (i) => ({
        id: i.id,
        user_id: userId,
        name: i.name,
        category: i.category,
        vision: i.vision,
        start_day: i.startDay,
        targets: i.targets,
        weekly_target_min: i.targets.at(-1)?.min ?? 0,
        ...stampRow(i),
      }),
    );
    await syncCollection<InterestItem>(
      'skill_tasks',
      startedAt,
      () => s().interestItems,
      (interestItems) => s().setSyncState({ interestItems }),
      (r) => ({
        id: r.id as string,
        interestId: r.hub_id as string,
        kind: r.status === 'done' ? 'done' : 'idea',
        text: r.title as string,
        doneOn: undef(r.done_on as string | null),
        ...stamps(r),
      }),
      (x) => ({
        id: x.id,
        hub_id: x.interestId,
        user_id: userId,
        kind: 'idea',
        status: x.kind === 'done' ? 'done' : 'active',
        title: x.text,
        done_on: nul(x.doneOn),
        ...stampRow(x),
      }),
    );
    await syncCollection<InterestSession>(
      'skill_sessions',
      startedAt,
      () => s().interestSessions,
      (interestSessions) => s().setSyncState({ interestSessions }),
      (r) => ({
        id: r.id as string,
        interestId: r.hub_id as string,
        day: r.day as string,
        minutes: r.minutes as number,
        ...stamps(r),
      }),
      (x) => ({ id: x.id, hub_id: x.interestId, user_id: userId, day: x.day, minutes: x.minutes, ...stampRow(x) }),
    );
    return undefined;
  } catch {
    return 'İlgi alanları henüz buluta yedeklenemiyor; bu cihazda saklanıyor.';
  }
}

// ── Kişisel ayarlar ────────────────────────────────────────────────────────
const MVD_KEEP_DAYS = 30;

async function syncSettings(userId: string): Promise<string | undefined> {
  try {
    const { data, error } = await supabase!.from('profiles').select('settings').eq('id', userId).single();
    if (error) throw error;
    const remote = parseSettings(data.settings);
    const local = useSettings.getState();
    // Cihaz başka bir hesabın ayarlarını taşıyorsa onlar bu hesaba geçmez.
    const mine = local.ownerId && local.ownerId !== userId ? {} : local.entries;
    const merged = pruneSettings(mergeSettings(mine, remote), addDays(dayKey(new Date()), -MVD_KEEP_DAYS));
    if (local.ownerId !== userId || hasNewer(merged, mine) || Object.keys(mine).some((k) => !merged[k])) {
      useSettings.setState({ ownerId: userId, entries: merged });
    }

    const app = useAppStore.getState();
    const days = mvdDays(merged);
    if (!isTimeTraveling() && Object.entries(days).some(([d, on]) => !!app.mvdByDay[d] !== on)) {
      app.setSyncState({ mvdByDay: { ...app.mvdByDay, ...days } });
    }

    if (hasNewer(merged, remote)) {
      const { error: e } = await supabase!.from('profiles').update({ settings: merged }).eq('id', userId);
      if (e) throw e;
    }
    return undefined;
  } catch {
    return 'Kişisel ayarlar henüz buluta yedeklenemiyor; bu cihazda saklanıyor.';
  }
}

// ── Hesaba katılım ─────────────────────────────────────────────────────────
/** Bu cihaz bu hesapla ilk kez eşitleniyor: yerel satırları hesaba uygun kimliklerle hazırla. */
async function joinIfNew(userId: string, remoteTasks: Row[], remoteRules: Row[]) {
  const s = useAppStore.getState();
  if (s.ownerId === userId) return;
  // Bu sürümden önce eşitlenmiş cihaz: veri zaten bu oturumun hesabında.
  if (s.lastPushAt) return s.setSyncState({ ownerId: userId });

  let blockIds = new Set<string>();
  try {
    blockIds = new Set((await pullTable('weekly_blocks', '1970-01-01T00:00:00Z')).map((r) => r.id as string));
  } catch {
    // Ders tablosu okunamadı: bu cihazın dersleri yeni kimlik alır.
  }
  const now = useAppStore.getState();
  const merged = joinAccount(
    { tasks: now.tasks, rules: now.rules, blocks: now.blocks },
    {
      tasks: new Set(remoteTasks.map((r) => r.id as string)),
      rules: new Set(remoteRules.map((r) => r.id as string)),
      blocks: blockIds,
    },
    { random: randomUUID, ruleInstance: ruleInstanceId, classInstance: classInstanceId },
  );
  now.setSyncState({ ...merged, pendingDeletes: [], ownerId: userId });
}

// ── Dışa açık ─────────────────────────────────────────────────────────────
let running: Promise<void> | null = null;
let again = false;

// Geçmiş günlerin kapanışı ilk eşitlemeyi bekler (oturum yoksa 5 sn, bağlantı takılırsa en çok 20 sn).
const bootAt = Date.now();
setPastGate(() => {
  if (!supabase || isTimeTraveling()) return true;
  const { status, lastSyncedAt } = useSyncStatus.getState();
  if (lastSyncedAt || status === 'off' || status === 'paused' || status === 'error') return true;
  return Date.now() - bootAt > (status === 'signed_out' ? 5000 : 20000);
});
const rolloverIfReady = () => {
  if (useAppStore.persist.hasHydrated()) useAppStore.getState().rollover(); // diskteki veri yüklenmeden gün kapatılmaz
};
useSyncStatus.subscribe((st, prev) => {
  if (st.status !== prev.status || st.lastSyncedAt !== prev.lastSyncedAt) rolloverIfReady();
});
// Bekleme süreleri dolunca kapı açılır; 30 sn'lik düzenli kontrolü beklemeden gün kapansın.
if (typeof setTimeout === 'function') for (const ms of [5100, 20100]) setTimeout(rolloverIfReady, ms);

/** Sürmekte olan eşitlemenin bitmesini bekler (en çok 4 sn). */
export const settleSync = (): Promise<unknown> => Promise.race([running ?? Promise.resolve(), new Promise((r) => setTimeout(r, 4000))]);

/** Çek → birleştir → gönder. Aynı anda tek çalışır; arada istek gelirse bir tur daha. */
export function syncNow(quiet = false): Promise<void> {
  if (!supabase) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!user) {
        useSyncStatus.setState({ status: 'signed_out', email: undefined });
        return;
      }
      // Zaman simülasyonu açıkken test verisi buluta gitmesin.
      // Yalnızca ayarlar (sıfırlama işareti dahil) gider: test sıfırlaması buluttaki eski durumla ezilmez.
      if (isTimeTraveling()) {
        await syncSettings(user.id);
        useSyncStatus.setState({ status: 'paused', email: user.email });
        return;
      }
      // Arka plandaki düzenli kontrol arayüzde yanıp sönmesin.
      if (!quiet || useSyncStatus.getState().status !== 'idle') {
        useSyncStatus.setState({ status: 'syncing', email: user.email, error: undefined });
      }
      try {
        const startedAt = new Date().toISOString();
        const owner = useAppStore.getState().ownerId;
        if (owner && owner !== user.id) useAppStore.getState().resetForAccount(user.id);
        const cursor = useAppStore.getState().syncCursor ?? '1970-01-01T00:00:00Z';
        const [t, r, d] = await Promise.all([
          pullTable('tasks', cursor),
          pullTable('recurring_rules', cursor),
          pullTable('chain_days', cursor),
        ]);
        await joinIfNew(user.id, t, r);
        applyPull(t, r, d);
        useAppStore.getState().ensureFamilyRule();
        useAppStore.getState().setSyncState({ syncCursor: maxCursor(useAppStore.getState().syncCursor, t, r, d) });
        const blocksNote = await syncBlocks(user.id, startedAt);
        const notesNote = await syncNotes(user.id, startedAt);
        const interestsNote = await syncInterests(user.id, startedAt);
        const settingsNote = await syncSettings(user.id);
        await push(user.id, startedAt);
        useSyncStatus.setState({
          status: 'idle',
          lastSyncedAt: new Date().toISOString(),
          note: [blocksNote, notesNote, interestsNote, settingsNote].filter(Boolean).join(' ') || undefined,
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
        if (e instanceof SimPause) useSyncStatus.setState({ status: 'paused' });
        else useSyncStatus.setState({ status: 'error', error: msg });
        again = false;
      }
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}
