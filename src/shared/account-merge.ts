// Hesaba ilk katılım: cihazdaki veriyi, başka bir hesapla çakışmayacak biçimde bu hesaba hazırlar.
// Bağımlılıksız; kimlik üreticileri dışarıdan verilir. Testler: tests/account-merge.test.mjs
//
// Aynı cihaz önce başka bir hesapla eşitlendiyse görevlerin kimlikleri sunucuda o hesaba aittir; aynı kimlikle
// yazmak reddedilir ve TÜM senkron durur. Bu yüzden bu hesapta bulunmayan satırlar yeni kimlik alır.

interface TaskLike {
  id: string;
  title: string;
  status: string;
  source: string;
  planDate: string | null;
  ruleId?: string;
  sourceRef?: string;
}
interface WithId {
  id: string;
}

/** Eski sürümlerin her cihazda açılışta eklediği örnek görevler. */
export const SAMPLE_TITLES = ['Günün en önemli işine 25 dk odaklan', '10 dakika yürüyüş', 'Süt'];

const isUntouchedSample = (t: TaskLike) =>
  SAMPLE_TITLES.includes(t.title) && t.source === 'manual' && t.status === 'pending' && !t.ruleId && !t.sourceRef;

export interface MergeIds {
  random: () => string;
  ruleInstance: (ruleId: string, day: string) => string;
  classInstance: (blockId: string, day: string) => string;
}

export function joinAccount<T extends TaskLike, R extends WithId, B extends WithId>(
  local: { tasks: T[]; rules: R[]; blocks: B[] },
  remote: { tasks: Set<string>; rules: Set<string>; blocks: Set<string> },
  ids: MergeIds,
): { tasks: T[]; rules: R[]; blocks: B[] } {
  const ruleMap = new Map<string, string>();
  const blockMap = new Map<string, string>();
  const taskMap = new Map<string, string>();
  for (const r of local.rules) if (!remote.rules.has(r.id)) ruleMap.set(r.id, ids.random());
  for (const b of local.blocks) if (!remote.blocks.has(b.id)) blockMap.set(b.id, ids.random());

  // Hesapta zaten veri varsa el değmemiş örnekler taşınmaz (yoksa her cihaz bir kopya daha ekler).
  const kept = local.tasks.filter((t) => remote.tasks.size === 0 || remote.tasks.has(t.id) || !isUntouchedSample(t));

  for (const t of kept) {
    if (remote.tasks.has(t.id)) continue;
    const rule = t.ruleId && (ruleMap.get(t.ruleId) ?? t.ruleId);
    const block = t.sourceRef?.startsWith('class:') ? t.sourceRef.slice(6) : undefined;
    if (rule && t.planDate) taskMap.set(t.id, ids.ruleInstance(rule, t.planDate));
    else if (block && t.planDate) taskMap.set(t.id, ids.classInstance(blockMap.get(block) ?? block, t.planDate));
    else taskMap.set(t.id, ids.random());
  }

  const mapRef = (ref: string | undefined) => {
    if (ref?.startsWith('class:')) return `class:${blockMap.get(ref.slice(6)) ?? ref.slice(6)}`;
    if (ref?.startsWith('project:')) return `project:${taskMap.get(ref.slice(8)) ?? ref.slice(8)}`;
    return ref;
  };

  const seen = new Set<string>();
  const tasks: T[] = [];
  for (const t of kept) {
    const id = taskMap.get(t.id) ?? t.id;
    if (seen.has(id)) continue;
    seen.add(id);
    tasks.push({ ...t, id, ruleId: t.ruleId && (ruleMap.get(t.ruleId) ?? t.ruleId), sourceRef: mapRef(t.sourceRef) });
  }
  return {
    tasks,
    rules: local.rules.map((r) => ({ ...r, id: ruleMap.get(r.id) ?? r.id })),
    blocks: local.blocks.map((b) => ({ ...b, id: blockMap.get(b.id) ?? b.id })),
  };
}
