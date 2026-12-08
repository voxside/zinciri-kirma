// Veri modeli — Supabase şemasıyla birebir (camelCase).
// Şema: supabase/migrations/20261125000000_init.sql — eşleme: src/lib/sync.ts
//
// Kategori anahtarları (veritabanında sabit kalır) → arayüz adları:
//   todo → Rutin · project → Projeler · shopping → Alınacaklar · call → Aranacaklar

import type { RuleSchedule } from '@/shared/day-plan';
import type { WeekTarget } from '@/shared/interests';
import type { ScheduleBlock } from '@/shared/schedule';

export type TaskCategory = 'todo' | 'project' | 'shopping' | 'call';
export type Level3 = 'low' | 'medium' | 'high';
export type TaskStatus = 'pending' | 'done' | 'skipped' | 'snoozed';
export type TaskSource = 'manual' | 'ai_chat' | 'calendar' | 'birthday' | 'routine' | 'skill' | 'ingest';
export type ChainStatus = 'in_progress' | 'full' | 'saved' | 'broken' | 'frozen';
/** front = günlük akış, back = zincirin arka yüzü (güne özel / niş) */
export type TaskFace = 'front' | 'back';
export type Currency = 'TRY' | 'USD' | 'EUR';

export interface Task {
  id: string; // uuid
  category: TaskCategory;
  face: TaskFace;
  title: string;
  /** Alınacaklar: çok satırlı hesap / taksit / mağaza notları */
  notes?: string;
  priority: Level3;
  energyRequired: Level3;
  estMinutes?: number;
  /** Alınacaklar: hedef alınma tarihi · Projeler: teslim tarihi (YYYY-MM-DD) */
  dueDate?: string;
  /** Görevi yapacağım saat (HH:mm) — sıralama buna göre */
  dueTime?: string;
  status: TaskStatus;
  quantity?: string; // shopping
  price?: number; // shopping
  currency?: Currency; // shopping
  contactName?: string; // call
  contactPhone?: string; // call
  /** Projeler: toplam efor (dk) */
  effortMinutes?: number;
  /** Projeler: kaç güne yayılacak */
  spanDays?: number;
  /** Projeler: ilerleme 0–100 */
  progress?: number;
  source: TaskSource;
  sourceRef?: string;
  completedAt?: string; // ISO
  createdAt: string; // ISO
  /** Hangi günün halkasına sayılıyor. null = "Sonra" (zincire sayılmaz). */
  planDate: string | null;
  /** Minimum Uygulanabilir Gün'de halkayı kurtaran kritik görev. */
  isMinimum: boolean;
  /** Sabit kuraldan üretildiyse kuralın id'si. */
  ruleId?: string;
  skillTaskId?: string;
  ingestId?: string;
  needsReview?: boolean;
  /** Tamamlandıktan sonra listeden kaldırıldı — halkadaki puanı korunur. */
  hiddenAt?: string;
  /** Son yerel değişiklik (senkronizasyonda son yazan kazanır). */
  updatedAt: string;
}

/** Tekrar aralığı (gün): her gün / 3 günde bir / haftada bir / 2 haftada bir */
export type RepeatInterval = 1 | 3 | 7 | 14;

export const REPEAT_LABEL: Record<RepeatInterval, string> = {
  1: 'Her gün',
  3: '3 günde bir',
  7: 'Haftada bir',
  14: '2 haftada bir',
};

/** Dar alanlar (seçici düğmeler) için kısa etiketler. */
export const REPEAT_SHORT: Record<RepeatInterval, string> = {
  1: 'Her gün',
  3: '3 günde',
  7: 'Haftada',
  14: '2 haftada',
};

/** Sabit (tekrarlı) görev kuralı. Her vade gününde bir görev kopyası üretir. */
export interface RecurringRule {
  id: string;
  category: TaskCategory;
  face: TaskFace;
  title: string;
  intervalDays: RepeatInterval;
  /** Belirli günler; varsa intervalDays yerine geçer. null = özellikle kaldırıldı. */
  schedule?: RuleSchedule | null;
  /** Tekrarın başladığı gün; vade günleri buna göre hesaplanır. */
  anchorDate: string;
  pinOrder?: number;
  countsForChain: boolean;
  active: boolean;
  // Üretilen görev kopyalarının şablonu
  priority: Level3;
  energyRequired: Level3;
  estMinutes?: number;
  dueTime?: string;
  contactPhone?: string;
  isMinimum: boolean;
  updatedAt: string;
}

export type NewRuleInput = Pick<RecurringRule, 'category' | 'title' | 'intervalDays'> &
  Partial<
    Pick<RecurringRule, 'schedule' | 'face' | 'priority' | 'energyRequired' | 'estMinutes' | 'dueTime' | 'contactPhone' | 'isMinimum'>
  >;

/** Haftalık ders tanımı (weekly_blocks, kind = 'class'). Kurallar: src/shared/schedule.ts */
export interface ClassBlock extends ScheduleBlock {
  updatedAt: string;
}

/** Not defteri (memory_items, kind = 'note'). Silinen not, senkron için deletedAt ile durur. */
export interface Note {
  id: string;
  title: string;
  content: string;
  pinned: boolean;
  /** Sıkıştırılmış resimler (data URL, en çok 4). Bulutta file_path sütununda. */
  images?: string[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

/** İlgi alanı (skill_hubs). Kurallar: src/shared/interests.ts */
export interface Interest {
  id: string;
  name: string;
  category: string;
  /** Gelecek vizyonu (kısa metin) */
  vision: string;
  startDay: string;
  targets: WeekTarget[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

/** done: "Neler Yaptım?" · idea: "Neler Yapabilirim?" (skill_tasks) */
export interface InterestItem {
  id: string;
  interestId: string;
  kind: 'done' | 'idea';
  text: string;
  doneOn?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

/** Kayıtlı çalışma süresi (skill_sessions) */
export interface InterestSession {
  id: string;
  interestId: string;
  day: string;
  minutes: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type ClassInput = Pick<ClassBlock, 'weekday' | 'startTime' | 'endTime' | 'title' | 'validFrom'> &
  Partial<Pick<ClassBlock, 'code' | 'room' | 'teacher' | 'validUntil'>>;

export interface DaySnapshotItem {
  id: string;
  title: string;
  category: TaskCategory;
  face: TaskFace;
}

export interface ChainDay {
  day: string; // YYYY-MM-DD
  status: ChainStatus;
  targetPoints: number;
  earnedPoints: number;
  mvdMode: boolean;
  /** Gün kapanırken: tamamlananlar / yapılmayanlar (geçmiş gün kartı için). */
  snapshot: { done: DaySnapshotItem[]; missed: DaySnapshotItem[] };
  closedAt?: string;
  updatedAt: string;
}

export type NewTaskInput = Pick<Task, 'category' | 'title'> &
  Partial<
    Pick<
      Task,
      | 'face'
      | 'notes'
      | 'priority'
      | 'energyRequired'
      | 'estMinutes'
      | 'dueDate'
      | 'dueTime'
      | 'quantity'
      | 'price'
      | 'currency'
      | 'contactName'
      | 'contactPhone'
      | 'effortMinutes'
      | 'spanDays'
      | 'progress'
      | 'isMinimum'
      | 'planDate'
      | 'source'
      | 'sourceRef'
      | 'ruleId'
    >
  >;

export const CATEGORIES: TaskCategory[] = ['todo', 'project', 'shopping', 'call'];

export const CATEGORY_LABEL: Record<TaskCategory, string> = {
  todo: 'Rutin',
  project: 'Projeler',
  shopping: 'Alınacaklar',
  call: 'Aranacaklar',
};

/** Dar sekmeler için */
export const CATEGORY_SHORT: Record<TaskCategory, string> = {
  todo: 'Rutin',
  project: 'Proje',
  shopping: 'Alınacak',
  call: 'Aranacak',
};

/**
 * Listeler ekranının sekmeleri. Veritabanında yeni tür yok: "Yapılacak" (task), tekrarı olmayan (kurala ve derse bağlı
 * olmayan) todo görevidir; tekrarlı todo'lar "Rutin"de kalır.
 */
export type ListKey = 'todo' | 'project' | 'task' | 'shopping' | 'call';
export const LISTS: ListKey[] = ['todo', 'project', 'task', 'shopping', 'call'];
/** Üst sekmeler: Rutin · Proje · Görev */
export type ListGroup = 'todo' | 'project' | 'tasks';
/** "Görev" sekmesinin alt sekmeleri */
export const TASK_LISTS: ListKey[] = ['call', 'task', 'shopping'];
export const LIST_CATEGORY: Record<ListKey, TaskCategory> = { todo: 'todo', project: 'project', task: 'todo', shopping: 'shopping', call: 'call' };
export const LIST_SHORT: Record<ListKey, string> = { todo: 'Rutin', project: 'Proje', task: 'Yapılacak', shopping: 'Alınacak', call: 'Aranacak' };
/** Görev hangi listede görünür. classRef: ders kopyası mı (sourceRef "class:…") */
export function listOf(t: { category: TaskCategory; ruleId?: string | null; sourceRef?: string | null }): ListKey {
  if (t.category !== 'todo') return t.category;
  return t.ruleId || t.sourceRef?.startsWith('class:') ? 'todo' : 'task';
}
export const groupOf = (l: ListKey): ListGroup => (l === 'todo' || l === 'project' ? l : 'tasks');

export const LEVEL_LABEL: Record<Level3, string> = {
  low: 'Düşük',
  medium: 'Orta',
  high: 'Yüksek',
};

export const CURRENCY_SYMBOL: Record<Currency, string> = { TRY: '₺', USD: '$', EUR: '€' };
