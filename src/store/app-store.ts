import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appNowIso, realNowIso } from '@/lib/app-time';
import { celebrate } from '@/lib/celebrate';
import { noteCompletion } from '@/lib/joke';
import { closingStatus, computeDay, isLinkIntact } from '@/lib/chain';
import { addDays, dayKey, dayStamp, daysBetween } from '@/lib/date';
import { allowAction } from '@/lib/guest-guard';
import { classInstanceId, ruleInstanceId } from '@/lib/ids';
import { carryAction, EXAMPLE_REF, flexStatus, isPendingExample, missingRuleInstances, ruleDueOn, type RuleSchedule, rulesDueWithoutCopy } from '@/shared/day-plan';
import { MAX_SESSION_MIN, timerMinutes, weekProgress, weekStart, withTarget } from '@/shared/interests';
import { dailyMinutes, projectsNeedingSession, sessionGain, sessionProjectId, sessionRef } from '@/shared/project-plan';
import { classBlockId, classRef, durationMinutes, isBlockOn, missingClasses } from '@/shared/schedule';
import { recordMvd, setChainSource } from '@/store/settings-store';
import type {
  ChainDay,
  ClassBlock,
  ClassInput,
  DaySnapshotItem,
  Interest,
  InterestItem,
  InterestSession,
  NewRuleInput,
  NewTaskInput,
  Note,
  RecurringRule,
  Task,
} from '@/types/models';

function makeTask(input: NewTaskInput, today: string): Task {
  return {
    id: randomUUID(),
    category: input.category,
    face: input.face ?? 'front',
    title: input.title.trim(),
    notes: input.notes,
    priority: input.priority ?? 'medium',
    energyRequired: input.energyRequired ?? 'medium',
    estMinutes: input.estMinutes,
    dueDate: input.dueDate,
    dueTime: input.dueTime,
    quantity: input.quantity,
    price: input.price,
    currency: input.currency,
    contactName: input.contactName,
    contactPhone: input.contactPhone,
    effortMinutes: input.effortMinutes,
    spanDays: input.spanDays,
    progress: input.progress,
    status: 'pending',
    source: input.source ?? 'manual',
    sourceRef: input.sourceRef,
    ruleId: input.ruleId,
    createdAt: appNowIso(),
    updatedAt: realNowIso(),
    planDate: input.planDate === undefined ? today : input.planDate,
    isMinimum: input.isMinimum ?? false,
  };
}

/** Projeden bugüne çalışma oturumu (sıradan bir yapılacak görev; puanı da öyle). */
function projectSession(p: Task, today: string): Task {
  return makeTask(
    {
      category: 'todo',
      title: `${p.title} — çalışma`,
      priority: p.priority,
      energyRequired: 'high',
      estMinutes: dailyMinutes(p, today),
      sourceRef: sessionRef(p.id),
    },
    today,
  );
}

/** Teslim tarihi/çalışma süresi olan açık projelere bugünün oturumunu ekler (yalnızca `only` verilen projeler için, varsa). */
function withProjectSessions(tasks: Task[], today: string, only?: string): Task[] {
  const need = projectsNeedingSession(tasks, today).filter((p) => (!only || p.id === only) && p.sourceRef !== EXAMPLE_REF);
  return need.length ? [...need.map((p) => projectSession(p, today)), ...tasks] : tasks;
}

function makeRule(input: NewRuleInput, today: string, extra?: Partial<RecurringRule>): RecurringRule {
  return {
    id: randomUUID(),
    category: input.category,
    face: input.face ?? 'front',
    title: input.title.trim(),
    intervalDays: input.intervalDays,
    ...(input.schedule ? { schedule: input.schedule } : {}),
    anchorDate: today,
    countsForChain: true,
    active: true,
    priority: input.priority ?? 'medium',
    energyRequired: input.energyRequired ?? 'medium',
    estMinutes: input.estMinutes,
    dueTime: input.dueTime,
    contactPhone: input.contactPhone,
    isMinimum: input.isMinimum ?? false,
    updatedAt: realNowIso(),
    ...extra,
  };
}

/**
 * Vadesi gelen her aktif kural için bugünün kopyasını üretir.
 * Seyrek kurallarda (3/7/14 gün) bekleyen bir kopya varsa yenisi açılmaz — önce o bitsin.
 */
/** Kuralın o güne ait görev kopyası (kimlik vade gününden: her cihazda aynı). */
function ruleTask(r: RecurringRule, day: string, dueDay: string): Task {
  return {
    ...makeTask(
      {
        category: r.category,
        face: r.face,
        title: r.title,
        ruleId: r.id,
        source: 'routine',
        priority: r.priority,
        energyRequired: r.energyRequired,
        estMinutes: r.estMinutes,
        dueTime: r.dueTime,
        contactPhone: r.contactPhone,
        isMinimum: r.isMinimum,
      },
      day,
    ),
    // Her cihazda aynı kimlik → senkronizasyonda çift kopya oluşmaz.
    id: ruleInstanceId(r.id, dueDay),
    updatedAt: dayStamp(day),
  };
}

export function ensureRuleInstances(tasks: Task[], rules: RecurringRule[], today: string): Task[] {
  const missing = missingRuleInstances(tasks, rules, today);
  if (missing.length === 0) return tasks;
  return [...missing.map(({ rule, dueDay }) => ruleTask(rule, today, dueDay)), ...tasks];
}

/**
 * Geçmiş günler ilk eşitleme bitince kapatılır: öteki cihazda tamamlanan iş gelmeden gün "kırık" kapanmasın.
 * Kapıyı sync.ts kurar (oturum yoksa ya da Zaman Testinde hemen açık).
 */
let pastGate: () => boolean = () => true;
const dayRank = (s: string) => (s === 'full' ? 3 : s === 'saved' || s === 'frozen' ? 2 : s === 'broken' ? 1 : 0);
export const setPastGate = (fn: () => boolean) => {
  pastGate = fn;
};

/** Dersin görev kopyasına yansıyan alanları. */
const classFields = (b: ClassBlock) => ({
  title: b.code ? `${b.code} ${b.title}` : b.title,
  dueTime: b.startTime,
  estMinutes: durationMinutes(b),
});

/** Bugünün dersleri için henüz yoksa görev kopyası üretir. */
export function ensureClassInstances(tasks: Task[], blocks: ClassBlock[], today: string): Task[] {
  const missing = missingClasses(tasks, blocks, today);
  if (missing.length === 0) return tasks;
  const created = missing.map((b) => ({
    ...makeTask({ category: 'todo', source: 'routine', sourceRef: classRef(b.id), ...classFields(b) }, today),
    id: classInstanceId(b.id, today),
    updatedAt: dayStamp(today),
  }));
  return [...created, ...tasks];
}

const ensureInstances = (tasks: Task[], rules: RecurringRule[], blocks: ClassBlock[], today: string) =>
  ensureClassInstances(ensureRuleInstances(tasks, rules, today), blocks, today);

const snap = (t: Task): DaySnapshotItem => ({ id: t.id, title: t.title, category: t.category, face: t.face });

/** Kalıcı alanlar — Zaman Test Paneli yedeği de bunları kullanır. */
export const PERSISTED_KEYS = [
  'tasks',
  'rules',
  'blocks',
  'notes',
  'ownerId',
  'chainDays',
  'mvdByDay',
  'firstDay',
  'lastRolloverDay',
  'pendingDeletes',
  'syncCursor',
  'lastPushAt',
  'blocksCursor',
  'blocksPushAt',
  'notesCursor',
  'notesPushAt',
  'interests',
  'interestItems',
  'interestSessions',
  'interestTimer',
  'extraSync',
] as const;

interface AppState {
  tasks: Task[];
  rules: RecurringRule[];
  /** Haftalık ders programı. Silinenler senkron için deletedAt ile durur. */
  blocks: ClassBlock[];
  notes: Note[];
  interests: Interest[];
  interestItems: InterestItem[];
  interestSessions: InterestSession[];
  /** Çalışan kronometre (yalnızca bu cihazda; gerçek saat, ms). */
  interestTimer: { interestId: string; startedAt: number } | null;
  /** Ek tabloların senkron imleçleri (tablo adına göre). */
  extraSync: Record<string, { cursor: string | null; pushAt: string | null }>;
  /** Cihazdaki verinin eşitlendiği hesap. Hesap değişince eski hesabın verisi yenisine karışmaz. */
  ownerId: string | null;
  /** Kapanmış günler (geçmiş halkalar). */
  chainDays: Record<string, ChainDay>;
  /** Gün bazında Minimum Uygulanabilir Gün modu. */
  mvdByDay: Record<string, boolean>;
  firstDay: string;
  lastRolloverDay: string;
  /** Kalıcı değil — her açılışta ve gün dönümünde güncellenir. */
  today: string;

  // Senkronizasyon durumu
  pendingDeletes: string[];
  syncCursor: string | null;
  lastPushAt: string | null;
  /** Ders programının kendi imleçleri: tablosu hazır değilse diğer senkronu engellemesin. */
  blocksCursor: string | null;
  blocksPushAt: string | null;
  notesCursor: string | null;
  notesPushAt: string | null;

  addInterest: (input: { name: string; category: string; vision: string; targetMin: number }) => void;
  /** targetMin bu haftadan itibaren geçerli olur; geçmiş haftalar değişmez. */
  updateInterest: (id: string, patch: Partial<Pick<Interest, 'name' | 'category' | 'vision'>> & { targetMin?: number }) => void;
  deleteInterest: (id: string) => void;
  addInterestItem: (interestId: string, kind: InterestItem['kind'], text: string) => void;
  /** Fikir gerçekleşti → "Neler Yaptım?" (ya da geri). */
  setInterestItemKind: (id: string, kind: InterestItem['kind']) => void;
  deleteInterestItem: (id: string) => void;
  /** Kaydın kimliğini döndürür (geri almak için); kayıt yapılmadıysa null. */
  logInterestMinutes: (interestId: string, minutes: number) => string | null;
  deleteInterestSession: (id: string) => void;
  startInterestTimer: (interestId: string) => void;
  /** Kronometreyi durdurur; save ise geçen süreyi (en az 1 dk) kaydeder. Kaydedilen dakikayı döndürür. */
  stopInterestTimer: (save: boolean) => number;
  saveNote: (input: Pick<Note, 'title' | 'content' | 'pinned'> & { id?: string; images?: string[] }) => void;
  deleteNote: (id: string) => void;
  /** Başka hesaba geçildi: cihazı o hesap için boşalt (eski hesabın verisi kendi bulutunda kalır). */
  resetForAccount: (userId: string | null) => void;
  /** Hesapta sabit aile kuralı yoksa ekler. */
  addClasses: (inputs: ClassInput[]) => void;
  updateClass: (id: string, patch: Partial<ClassInput>) => void;
  deleteClass: (id: string) => void;
  /** Dönem başlangıç/bitişini tüm derslere uygular. */
  setTerm: (from: string, until: string | undefined) => void;
  /** Bugünkü ders: yapılmayacak (zinciri etkilemez) / geri al. */
  setClassCancelled: (blockId: string, cancelled: boolean) => void;

  addTask: (input: NewTaskInput) => void;
  /** Sabit (kilitli) tekrarlı görev ekler; vadesi bugünse kopyası hemen listeye düşer. */
  addRule: (input: NewRuleInput) => void;
  /** Sabit görevin tekrar günlerini değiştirir; bugünün kopyası yeni güne göre düzelir. */
  updateRuleRepeat: (ruleId: string, repeat: { intervalDays: RecurringRule['intervalDays']; schedule: RuleSchedule | null }) => void;
  /** Rutinin adı ve saati; bugünkü bekleyen kopyası da güncellenir. */
  updateRuleDetails: (ruleId: string, patch: { title?: string; dueTime?: string | null }) => void;
  /** Yanlışlıkla tamamlanan ya da arşivlenen projeyi listeye geri alır. */
  restoreProject: (id: string) => void;
  /** Kullanıcının sabit görevini tamamen kaldırır: tekrar durur, bekleyen kopyalar silinir. */
  deleteRule: (ruleId: string) => void;
  /** Proje ilerlemesi (0–100); 100'de proje tamamlanır. */
  setProgress: (id: string, progress: number) => void;
  /** Projeden bugünün halkasına bir çalışma oturumu ekler. */
  addProjectSession: (projectId: string) => void;
  updateTask: (id: string, patch: Partial<Task>) => void;
  renameTask: (id: string, title: string) => void;
  /** true = tamamlandı, false = geri açıldı */
  toggleTask: (id: string) => boolean;
  hideTask: (id: string) => void;
  deleteTask: (id: string) => void;
  toggleMinimum: (id: string) => void;
  setMvdMode: (on: boolean) => void;
  rollover: () => void;
  setSyncState: (patch: Partial<Pick<AppState, 'tasks' | 'rules' | 'blocks' | 'chainDays' | 'mvdByDay' | 'pendingDeletes' | 'syncCursor' | 'lastPushAt' | 'blocksCursor' | 'blocksPushAt' | 'notes' | 'notesCursor' | 'notesPushAt' | 'ownerId' | 'interests' | 'interestItems' | 'interestSessions' | 'extraSync'>>) => void;
  resetSyncCursors: () => void;
}

export const isClassTask = (t: Pick<Task, 'sourceRef'>) => classBlockId(t.sourceRef) !== null;

/** Ders tanımı değişince bugünün (henüz katılınmamış) kopyasını tanımla uyumlu hâle getirir. */
function reconcileToday(tasks: Task[], before: ClassBlock[], after: ClassBlock[], today: string): Task[] {
  const prev = new Map(before.map((b) => [b.id, b]));
  const next = new Map(after.map((b) => [b.id, b]));
  const updatedAt = realNowIso();
  const fixed = tasks.map((t) => {
    const id = classBlockId(t.sourceRef);
    const b = id ? next.get(id) : undefined;
    if (!id || !b || t.planDate !== today || t.status === 'done' || prev.get(id) === b) return t;
    const was = !!prev.get(id) && isBlockOn(prev.get(id)!, today);
    const is = isBlockOn(b, today);
    const status = !is ? ('skipped' as const) : !was ? ('pending' as const) : t.status;
    return { ...t, ...classFields(b), status, updatedAt };
  });
  return ensureClassInstances(fixed, after, today);
}


/**
 * Kullanıcı eylemi günün halkasını tamamladıysa büyük kutlama, yalnızca bir iş bittiyse küçük kutlama.
 * `minor`: eylem bir işi bitirdi mi?
 */
function celebrateChange(before: AppState, after: AppState, minor: 'task' | 'goal' | null) {
  const status = (s: AppState) =>
    computeDay(s.tasks.filter((t) => t.planDate === s.today), !!s.mvdByDay[s.today]).status;
  const now = status(after);
  if (isLinkIntact(now) && status(before) !== now) celebrate(now === 'saved' ? 'saved' : 'day');
  else if (minor) celebrate(minor);
}

// ── Misafir kilidi ─────────────────────────────────────────────────────────
type ActionName = { [K in keyof AppState]: AppState[K] extends (...args: never[]) => unknown ? K : never }[keyof AppState];

/**
 * Her işlem burada sınıflanır; yeni işlem eklenip buraya yazılmazsa tsc hata verir.
 * user: kişinin kendi işlemi, misafirde kilitli (kayıt penceresi açılır). system: uygulamanın kendi işi (gün dönümü, senkron).
 */
const ACTIONS: Record<ActionName, 'user' | 'system'> = {
  addInterest: 'user',
  updateInterest: 'user',
  deleteInterest: 'user',
  addInterestItem: 'user',
  setInterestItemKind: 'user',
  deleteInterestItem: 'user',
  logInterestMinutes: 'user',
  deleteInterestSession: 'user',
  startInterestTimer: 'user',
  stopInterestTimer: 'user',
  saveNote: 'user',
  deleteNote: 'user',
  addClasses: 'user',
  updateClass: 'user',
  deleteClass: 'user',
  setTerm: 'user',
  setClassCancelled: 'user',
  addTask: 'user',
  addRule: 'user',
  updateRuleRepeat: 'user',
  updateRuleDetails: 'user',
  restoreProject: 'user',
  deleteRule: 'user',
  setProgress: 'user',
  addProjectSession: 'user',
  updateTask: 'user',
  renameTask: 'user',
  toggleTask: 'user',
  hideTask: 'user',
  deleteTask: 'user',
  toggleMinimum: 'user',
  setMvdMode: 'user',
  resetForAccount: 'system',
  rollover: 'system',
  setSyncState: 'system',
  resetSyncCursors: 'system',
};

/** Kilitli işlemin dönüş değeri: çağıran "olmadı" diye anlasın. */
const BLOCKED: Partial<Record<ActionName, unknown>> = { toggleTask: false, logInterestMinutes: null, stopInterestTimer: 0 };

/** Kullanıcı işlemlerini misafir kilidinin arkasına alır (depo kurulurken bir kez). */
function guardActions(state: AppState): AppState {
  const out = { ...state } as Record<string, unknown>;
  for (const [name, kind] of Object.entries(ACTIONS) as [ActionName, 'user' | 'system'][]) {
    if (kind !== 'user') continue;
    const fn = state[name] as (...args: unknown[]) => unknown;
    out[name] = (...args: unknown[]) => (allowAction() ? fn(...args) : BLOCKED[name]);
  }
  return out as unknown as AppState;
}

const initialToday = dayKey();

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => guardActions({
      // Temiz başlangıç: örnek görev yok.
      tasks: [],
      rules: [],
      chainDays: {},
      mvdByDay: {},
      firstDay: initialToday,
      lastRolloverDay: initialToday,
      today: initialToday,
      blocks: [],
      pendingDeletes: [],
      syncCursor: null,
      lastPushAt: null,
      blocksCursor: null,
      blocksPushAt: null,
      notes: [],
      notesCursor: null,
      notesPushAt: null,
      ownerId: null,
      interests: [],
      interestItems: [],
      interestSessions: [],
      interestTimer: null,
      extraSync: {},

      addInterest: ({ name, category, vision, targetMin }) =>
        set((s) => {
          const now = realNowIso();
          const interest: Interest = {
            id: randomUUID(),
            name: name.trim(),
            category: category.trim(),
            vision: vision.trim(),
            startDay: s.today,
            targets: withTarget([], weekStart(s.today), targetMin),
            createdAt: now,
            updatedAt: now,
          };
          return { interests: [...s.interests, interest] };
        }),

      updateInterest: (id, { targetMin, ...patch }) =>
        set((s) => ({
          interests: s.interests.map((i) =>
            i.id === id
              ? {
                  ...i,
                  ...patch,
                  targets: targetMin === undefined ? i.targets : withTarget(i.targets, weekStart(s.today), targetMin),
                  updatedAt: realNowIso(),
                }
              : i,
          ),
        })),

      deleteInterest: (id) =>
        set((s) => {
          const now = realNowIso();
          return {
            interests: s.interests.map((i) => (i.id === id ? { ...i, deletedAt: now, updatedAt: now } : i)),
            interestTimer: s.interestTimer?.interestId === id ? null : s.interestTimer,
          };
        }),

      addInterestItem: (interestId, kind, text) =>
        set((s) => {
          const clean = text.trim();
          if (!clean) return {};
          const now = realNowIso();
          const item: InterestItem = {
            id: randomUUID(),
            interestId,
            kind,
            text: clean,
            doneOn: kind === 'done' ? s.today : undefined,
            createdAt: now,
            updatedAt: now,
          };
          return { interestItems: [item, ...s.interestItems] };
        }),

      setInterestItemKind: (id, kind) =>
        set((s) => ({
          interestItems: s.interestItems.map((x) =>
            x.id === id ? { ...x, kind, doneOn: kind === 'done' ? s.today : undefined, updatedAt: realNowIso() } : x,
          ),
        })),

      deleteInterestItem: (id) =>
        set((s) => {
          const now = realNowIso();
          return { interestItems: s.interestItems.map((x) => (x.id === id ? { ...x, deletedAt: now, updatedAt: now } : x)) };
        }),

      logInterestMinutes: (interestId, minutes) => {
        const before = get();
        const interest = before.interests.find((i) => i.id === interestId && !i.deletedAt);
        const min = Math.round(Math.min(MAX_SESSION_MIN, minutes));
        if (!interest || !(min >= 1)) return null;
        const now = realNowIso();
        const session: InterestSession = { id: randomUUID(), interestId, day: before.today, minutes: min, createdAt: now, updatedAt: now };
        set((s) => ({ interestSessions: [...s.interestSessions, session] }));
        const week = weekStart(before.today);
        const state = (list: InterestSession[]) => weekProgress(interest, list, week, before.today).state;
        // Haftanın halkası bu kayıtla mühürlendiyse kutla.
        if (state(before.interestSessions) === 'open' && state(get().interestSessions) === 'sealed') celebrate('goal');
        return session.id;
      },

      deleteInterestSession: (id) =>
        set((s) => {
          const now = realNowIso();
          return { interestSessions: s.interestSessions.map((x) => (x.id === id ? { ...x, deletedAt: now, updatedAt: now } : x)) };
        }),

      startInterestTimer: (interestId) => {
        if (get().interestTimer) get().stopInterestTimer(true);
        set({ interestTimer: { interestId, startedAt: Date.now() } });
      },

      stopInterestTimer: (save) => {
        const timer = get().interestTimer;
        if (!timer) return 0;
        const min = timerMinutes(timer.startedAt, Date.now());
        set({ interestTimer: null });
        if (!save || min < 1) return 0;
        get().logInterestMinutes(timer.interestId, min);
        return min;
      },

      saveNote: ({ id, title, content, pinned, images }) =>
        set((s) => {
          const now = realNowIso();
          const body = content.trim();
          const pics = images?.length ? images : undefined;
          const fields = { title: title.trim() || body.split('\n')[0].slice(0, 60) || (pics ? 'Resim' : 'Not'), content: body, pinned, images: pics };
          return {
            notes: id
              ? s.notes.map((n) => (n.id === id ? { ...n, ...fields, updatedAt: now } : n))
              : [{ id: randomUUID(), ...fields, createdAt: now, updatedAt: now }, ...s.notes],
          };
        }),

      deleteNote: (id) =>
        set((s) => {
          const now = realNowIso();
          return { notes: s.notes.map((n) => (n.id === id ? { ...n, deletedAt: now, updatedAt: now } : n)) };
        }),

      resetForAccount: (userId) =>
        set((s) => ({
          tasks: [],
          rules: [],
          blocks: [],
          notes: [],
          chainDays: {},
          mvdByDay: {},
          pendingDeletes: [],
          firstDay: s.today,
          lastRolloverDay: s.today,
          syncCursor: null,
          lastPushAt: null,
          blocksCursor: null,
          blocksPushAt: null,
          notesCursor: null,
          notesPushAt: null,
          interests: [],
          interestItems: [],
          interestSessions: [],
          interestTimer: null,
          extraSync: {},
          ownerId: userId,
        })),

      addClasses: (inputs) =>
        set((s) => {
          const updatedAt = realNowIso();
          const blocks = [...s.blocks, ...inputs.map((x) => ({ ...x, id: randomUUID(), updatedAt }))];
          return { blocks, tasks: reconcileToday(s.tasks, s.blocks, blocks, s.today) };
        }),

      updateClass: (id, patch) =>
        set((s) => {
          const blocks = s.blocks.map((b) => (b.id === id ? { ...b, ...patch, updatedAt: realNowIso() } : b));
          return { blocks, tasks: reconcileToday(s.tasks, s.blocks, blocks, s.today) };
        }),

      deleteClass: (id) =>
        set((s) => {
          const now = realNowIso();
          const blocks = s.blocks.map((b) => (b.id === id ? { ...b, deletedAt: now, updatedAt: now } : b));
          return { blocks, tasks: reconcileToday(s.tasks, s.blocks, blocks, s.today) };
        }),

      setTerm: (from, until) =>
        set((s) => {
          const updatedAt = realNowIso();
          const blocks = s.blocks.map((b) =>
            b.deletedAt ? b : { ...b, validFrom: from, validUntil: until, updatedAt },
          );
          return { blocks, tasks: reconcileToday(s.tasks, s.blocks, blocks, s.today) };
        }),

      setClassCancelled: (blockId, cancelled) => {
        const before = get();
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.sourceRef === classRef(blockId) && t.planDate === s.today
              ? {
                  ...t,
                  status: cancelled ? ('skipped' as const) : ('pending' as const),
                  completedAt: undefined,
                  updatedAt: realNowIso(),
                }
              : t,
          ),
        }));
        if (cancelled) celebrateChange(before, get(), null);
      },

      addTask: (input) =>
        set((s) => {
          const task = makeTask(input, s.today);
          const tasks = [task, ...s.tasks];
          return { tasks: task.category === 'project' ? withProjectSessions(tasks, s.today, task.id) : tasks };
        }),

      addRule: (input) =>
        set((s) => {
          const rule = makeRule(input, s.today, { pinOrder: 10 + s.rules.length });
          const rules = [...s.rules, rule];
          return { rules, tasks: ensureRuleInstances(s.tasks, rules, s.today) };
        }),

      updateRuleDetails: (ruleId, patch) =>
        set((s) => {
          const old = s.rules.find((r) => r.id === ruleId);
          if (!old) return {};
          const updatedAt = realNowIso();
          const title = patch.title?.trim() || old.title;
          const dueTime = patch.dueTime === undefined ? old.dueTime : patch.dueTime || undefined;
          return {
            rules: s.rules.map((r) => (r.id === ruleId ? { ...r, title, dueTime, updatedAt } : r)),
            tasks: s.tasks.map((t) =>
              t.ruleId === ruleId && t.status === 'pending' && (t.planDate ?? s.today) >= s.today ? { ...t, title, dueTime, updatedAt } : t,
            ),
          };
        }),

      updateRuleRepeat: (ruleId, repeat) =>
        set((s) => {
          const old = s.rules.find((r) => r.id === ruleId);
          if (!old) return {};
          const updatedAt = realNowIso();
          const next: RecurringRule = {
            ...old,
            intervalDays: repeat.intervalDays,
            // Hiç gün seçilmemişse alanı yazma (eski veritabanı sütunu bilmeyebilir); kaldırıldıysa null.
            ...(repeat.schedule || old.schedule ? { schedule: repeat.schedule } : {}),
            anchorDate: s.today,
            updatedAt,
          };
          const rules = s.rules.map((r) => (r.id === ruleId ? next : r));
          const was = ruleDueOn(old, s.today);
          const is = ruleDueOn(next, s.today);
          const tasks = s.tasks.map((t) => {
            if (t.ruleId !== ruleId || t.planDate !== s.today) return t;
            if (t.status === 'pending' && !is) return { ...t, status: 'skipped' as const, updatedAt };
            if (t.status === 'skipped' && is && !was) return { ...t, status: 'pending' as const, updatedAt };
            return t;
          });
          return { rules, tasks: ensureRuleInstances(tasks, rules, s.today) };
        }),

      restoreProject: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === id
              ? { ...t, status: 'pending' as const, progress: Math.min(90, t.progress ?? 90), completedAt: undefined, hiddenAt: undefined, updatedAt: realNowIso() }
              : t,
          ),
        })),

      deleteRule: (ruleId) =>
        set((s) => {
          const rule = s.rules.find((r) => r.id === ruleId);
          if (!rule) return {};
          const doomed = s.tasks.filter((t) => t.ruleId === ruleId && t.status === 'pending').map((t) => t.id);
          return {
            rules: s.rules.map((r) =>
              r.id === ruleId ? { ...r, active: false, updatedAt: realNowIso() } : r,
            ),
            tasks: s.tasks.filter((t) => !doomed.includes(t.id)),
            pendingDeletes: [...s.pendingDeletes, ...doomed],
          };
        }),

      setProgress: (id, progress) => {
        const before = get();
        const wasDone = before.tasks.find((t) => t.id === id)?.status === 'done';
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== id) return t;
            const p = Math.max(0, Math.min(100, Math.round(progress)));
            const done = p >= 100;
            return {
              ...t,
              progress: p,
              status: done ? 'done' : 'pending',
              completedAt: done ? (t.completedAt ?? appNowIso()) : undefined,
              updatedAt: realNowIso(),
            };
          }),
        }));
        const isDone = get().tasks.find((t) => t.id === id)?.status === 'done';
        if (isDone && !wasDone) celebrateChange(before, get(), 'goal');
      },

      addProjectSession: (projectId) =>
        set((s) => {
          const p = s.tasks.find((t) => t.id === projectId);
          if (!p) return {};
          return { tasks: [projectSession(p, s.today), ...s.tasks] };
        }),

      updateTask: (id, patch) =>
        set((s) => {
          const t = s.tasks.find((x) => x.id === id);
          if (!t) return {};
          const safe = { ...patch };
          if (isClassTask(t)) {
            // Sabit kuralın adı, kategorisi, günü ve yüzü değiştirilemez.
            delete safe.title;
            delete safe.category;
            delete safe.planDate;
            delete safe.face;
          }
          // Düzenlenen örnek artık kullanıcının görevidir.
          if (t.sourceRef === EXAMPLE_REF && !('sourceRef' in safe)) safe.sourceRef = undefined;
          return { tasks: s.tasks.map((x) => (x.id === id ? { ...x, ...safe, updatedAt: realNowIso() } : x)) };
        }),

      renameTask: (id, title) => {
        const clean = title.trim();
        if (!clean) return;
        get().updateTask(id, { title: clean });
      },

      toggleTask: (id) => {
        const before = get();
        const { tasks, today } = before;
        const t = tasks.find((x) => x.id === id);
        if (!t) return false;
        const completing = t.status !== 'done';
        const updatedAt = realNowIso();
        // Proje oturumu bitince (ya da geri alınınca) projenin ilerlemesi de değişir.
        const projectId = sessionProjectId(t.sourceRef);
        const project = projectId ? tasks.find((x) => x.id === projectId && x.category === 'project') : undefined;
        const gain = project ? sessionGain(project, t.estMinutes) * (completing ? 1 : -1) : 0;
        set({
          tasks: tasks.map((x) => {
            if (project && x.id === project.id) {
              const p = Math.max(0, Math.min(100, (x.progress ?? 0) + gain));
              const fin = p >= 100;
              return { ...x, progress: p, status: fin ? 'done' : 'pending', completedAt: fin ? (x.completedAt ?? appNowIso()) : undefined, updatedAt };
            }
            return x.id !== id
              ? x
              : completing
                ? { ...x, status: 'done', completedAt: appNowIso(), planDate: x.planDate ?? today, updatedAt }
                : { ...x, status: 'pending', completedAt: undefined, hiddenAt: undefined, updatedAt };
          }),
        });
        if (completing) {
          celebrateChange(before, get(), 'task');
          noteCompletion();
        }
        return completing;
      },

      hideTask: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === id && t.status === 'done'
              ? { ...t, hiddenAt: appNowIso(), updatedAt: realNowIso() }
              : t,
          ),
        })),

      deleteTask: (id) =>
        set((s) => {
          const t = s.tasks.find((x) => x.id === id);
          if (!t || isClassTask(t)) return {};
          // Sabit görevin kopyası silinince kural onu yeniden üretmesin: bu sefer için "atlandı" say.
          if (t.ruleId && s.rules.some((r) => r.id === t.ruleId && r.active)) {
            const planDate = s.today;
            return {
              tasks: s.tasks.map((x) =>
                x.id === id ? { ...x, status: 'skipped' as const, planDate, updatedAt: realNowIso() } : x,
              ),
            };
          }
          return { tasks: s.tasks.filter((x) => x.id !== id), pendingDeletes: [...s.pendingDeletes, id] };
        }),

      toggleMinimum: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) =>
            t.id === id
              ? { ...t, isMinimum: !t.isMinimum, planDate: t.planDate ?? s.today, updatedAt: realNowIso() }
              : t,
          ),
        })),

      setMvdMode: (on) => {
        const before = get();
        set((s) => ({ mvdByDay: { ...s.mvdByDay, [s.today]: on } }));
        recordMvd(before.today, on);
        if (on) celebrateChange(before, get(), null);
      },

      rollover: () => {
        const today = dayKey();
        const s = get();
        if (s.lastRolloverDay === today) {
          const tasks = ensureInstances(s.tasks, s.rules, s.blocks, today);
          if (s.today !== today || tasks !== s.tasks) set({ today, tasks });
          return;
        }

        const yesterday = addDays(today, -1);
        const from = s.lastRolloverDay > s.firstDay ? s.lastRolloverDay : s.firstDay;
        if (from <= yesterday && !pastGate()) {
          // Eşitleme bekleniyor: yalnızca bugünün kopyaları; devir ve kapanış kapı açılınca.
          const tasks = ensureInstances(s.tasks, s.rules, s.blocks, today);
          if (s.today !== today || tasks !== s.tasks) set({ today, tasks });
          return;
        }
        const chainDays = { ...s.chainDays };
        // Zincir ilk görevli günle başlar: hiç kapanmış gün yokken görevsiz gün kapanmaz ("koptu" sayılmaz), başlangıç ileri kayar.
        let firstDay = s.firstDay;
        let started = Object.keys(chainDays).length > 0;

        if (from <= yesterday) {
          for (const day of daysBetween(from, yesterday)) {
            const known = chainDays[day];
            const mvd = !!s.mvdByDay[day];
            const planned = s.tasks.filter((t) => t.planDate === day);
            // Uygulama o gün hiç açılmadıysa (son açılış gününden sonrası) kuralların kopyası yok: vadesi olan rutinler
            // kaçırılmış sayılır. Açılan günde kopya bilerek silinmiş olabilir; ona dokunulmaz.
            const unopened = day > s.lastRolloverDay;
            const dayTasks = unopened ? [...rulesDueWithoutCopy(planned, s.rules, day).map((r) => ruleTask(r, day, day)), ...planned] : planned;
            const p = computeDay(dayTasks, mvd);
            if (!started && p.targetPoints <= 0) {
              firstDay = addDays(day, 1);
              continue;
            }
            started = true;
            // Haftanın ilk kaçırılan günü esneme günü olur (zincir kopmaz).
            const status = flexStatus(closingStatus(p), p.targetPoints, day, (d) => chainDays[d]?.status);
            // Gün öteki cihazdan kapanmış geldiyse yalnızca burada daha iyi sonuç varsa (o cihazın bilmediği iş) değiştirilir.
            // Damga aynı kalır: eşitlemede iyi durum kazanır, öteki cihaz da bunu alır.
            if (known && dayRank(status) <= dayRank(known.status)) continue;
            chainDays[day] = {
              day,
              status,
              targetPoints: p.targetPoints,
              earnedPoints: p.earnedPoints,
              mvdMode: mvd,
              snapshot: {
                done: dayTasks.filter((t) => t.status === 'done').map(snap),
                missed: dayTasks.filter((t) => t.status === 'pending' && !isPendingExample(t)).map(snap),
              },
              closedAt: appNowIso(),
              updatedAt: dayStamp(addDays(day, 1)),
            };
          }
        }

        const ruleById = new Map(s.rules.map((r) => [r.id, r]));
        const tasks = s.tasks.map((t) => {
          const action = carryAction(t, (id) => ruleById.get(id), today);
          if (action === 'keep') return t;
          // Gece yarısı damgası: başka cihazda bugün yapılan işaretleme bu otomatik değişikliğe ezilmez.
          const stamp = dayStamp(today);
          const updatedAt = Date.parse(t.updatedAt) > Date.parse(stamp) ? t.updatedAt : stamp;
          return action === 'skip'
            ? { ...t, status: 'skipped' as const, updatedAt }
            : { ...t, planDate: today, updatedAt };
        });

        // Yeni gün: kurallar, dersler ve teslimi yaklaşan projelerin çalışma oturumları.
        set({ chainDays, firstDay, tasks: withProjectSessions(ensureInstances(tasks, s.rules, s.blocks, today), today), lastRolloverDay: today, today });
      },

      setSyncState: (patch) => set(patch),
      resetSyncCursors: () => set({
          syncCursor: null,
          lastPushAt: null,
          blocksCursor: null,
          blocksPushAt: null,
          notesCursor: null,
          notesPushAt: null,
          extraSync: {},
        }),
    }),
    {
      name: 'zinciri-kirma/v1',
      version: 7,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => Object.fromEntries(PERSISTED_KEYS.map((k) => [k, s[k]])) as Partial<AppState>,
      migrate: (persisted, version) => {
        let s = persisted as Record<string, unknown>;
        const today = dayKey();
        // v1 → v2: uuid kimlikler, ön/arka yüz, updatedAt, gün anlık görüntüleri.
        if (version < 2) {
          const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);
          const tasks = ((s.tasks as Task[]) ?? []).map((t) => ({
            ...t,
            id: isUuid(t.id) ? t.id : randomUUID(),
            face: t.face ?? 'front',
            updatedAt: t.updatedAt ?? t.createdAt ?? realNowIso(),
          }));
          const chainDays = Object.fromEntries(
            Object.entries((s.chainDays as Record<string, ChainDay>) ?? {}).map(([k, d]) => [
              k,
              { ...d, snapshot: d.snapshot ?? { done: [], missed: [] }, updatedAt: d.updatedAt ?? d.closedAt ?? realNowIso() },
            ]),
          );
          s = { ...s, tasks, chainDays, rules: [], pendingDeletes: [], syncCursor: null, lastPushAt: null };
        }
        // v2 → v3: kurallarda tekrar aralığı + görev şablonu.
        if (version < 3) {
          type OldRule = Partial<RecurringRule> & { id: string; title: string; category: RecurringRule['category'] };
          const old = (s.rules as OldRule[]) ?? [];
          const rules: RecurringRule[] = old.map((r) => ({
            face: 'front',
            pinOrder: undefined,
            countsForChain: true,
            active: true,
            priority: 'medium',
            energyRequired: 'medium',
            estMinutes: 5,
            isMinimum: false,
            updatedAt: realNowIso(),
            ...r,
            intervalDays: r.intervalDays ?? 1,
            anchorDate: r.anchorDate ?? (s.firstDay as string) ?? today,
          }));
          s = { ...s, rules, tasks: ensureRuleInstances((s.tasks as Task[]) ?? [], rules, today) };
        }
        // v4 → v5: kilitli "sistem kuralı" kalktı. Eski aile rutini silinmez, sıradan (düzenlenebilir, kaldırılabilir) bir rutine döner.
        // Damga yenilenir: buluttaki satır da kilitsiz hâliyle güncellensin.
        if (version < 5) {
          type OldRule = RecurringRule & { systemKey?: string; isLocked?: boolean };
          const rules = ((s.rules as OldRule[]) ?? []).map(({ systemKey, isLocked, ...r }) =>
            systemKey || isLocked ? { ...r, pinOrder: systemKey ? undefined : r.pinOrder, updatedAt: realNowIso() } : r,
          );
          s = { ...s, rules };
        }
        // v5 → v6 (ve v7: işaretsiz eski örnekler de tanınır): dokunulmamış örnekler silinir, buluttan da kaldırılmak üzere sıraya girer.
        if (version < 7) {
          const tasks = (s.tasks as Task[]) ?? [];
          const doomed = tasks.filter(isPendingExample).map((t) => t.id);
          if (doomed.length) s = { ...s, tasks: tasks.filter((t) => !isPendingExample(t)), pendingDeletes: [...((s.pendingDeletes as string[]) ?? []), ...doomed] };
        }
        return s;
      },
    },
  ),
);

// Ayarlar deposu figür kaydını yazarken son sıfırlamayı bilsin.
setChainSource(() => {
  const s = useAppStore.getState();
  return { chainDays: s.chainDays, today: s.today };
});
