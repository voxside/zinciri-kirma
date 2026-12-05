// Rutinin buluttaki satırı (recurring_rules). Saf modül: eşitleme (src/lib/sync.ts) ve testler aynı satırı kullanır.

/** Satıra giren rutin alanları (RecurringRule bununla uyumludur). */
export interface RuleRowSource {
  id: string;
  category: string;
  face: string;
  title: string;
  intervalDays: number;
  schedule?: unknown;
  anchorDate: string;
  pinOrder?: number;
  countsForChain: boolean;
  active: boolean;
  priority: string;
  energyRequired: string;
  estMinutes?: number;
  dueTime?: string;
  contactPhone?: string;
  isMinimum: boolean;
  updatedAt: string;
}

const nul = <T>(v: T | undefined): T | null => (v === undefined ? null : v);

export function ruleRow(r: RuleRowSource, userId: string): Record<string, unknown> {
  return {
    id: r.id,
    user_id: userId,
    // Eski "sistem kuralı" alanları (system_key, is_locked) hiç gönderilmez: yeni satırda varsayılanları boş/kapalıdır,
    // eski satırda sunucudaki değer kalır. Göndermek, sunucuda eski kilit koruması duruyorsa bütün eşitlemeyi durduruyordu.
    category: r.category,
    face: r.face,
    title: r.title,
    interval_days: r.intervalDays,
    ...(r.schedule !== undefined ? { schedule: r.schedule } : {}),
    anchor_date: r.anchorDate,
    pin_order: nul(r.pinOrder),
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
