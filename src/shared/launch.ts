// Kestirme ile açılış adresleri (Apple Watch / iPhone Kestirmeler). Bağımlılıksız. Testler: tests/launch.test.mjs
//   ?quick=1 · ?view=today  → sade hızlı görünüm (sahne, tuval ve animasyon yüklenmez)
//   ?view=calendar          → doğrudan o sekme
// Aynı parametreler # ile de yazılabilir (#quick=1).

export interface Launch {
  quick: boolean;
  /** Doğrudan açılacak sekme */
  path: string | null;
}

const TODAY = ['today', 'bugun', 'quick', 'hizli'];
const PATHS: Record<string, string> = {
  lists: '/lists',
  listeler: '/lists',
  calendar: '/calendar',
  takvim: '/calendar',
  interests: '/interests',
  gelisim: '/interests',
  coach: '/coach',
  koc: '/coach',
  memory: '/memory',
  hafiza: '/memory',
  notes: '/memory',
  notlar: '/memory',
  settings: '/settings',
  ayarlar: '/settings',
  friends: '/friends',
  arkadaslar: '/friends',
  shortcuts: '/shortcuts',
  kestirmeler: '/shortcuts',
};

export function parseLaunch(search: string, hash: string): Launch {
  const q = new URLSearchParams(search);
  for (const [k, v] of new URLSearchParams(hash.replace(/^#[/?]*/, ''))) if (!q.has(k)) q.set(k, v);
  const view = (q.get('view') ?? '').toLowerCase();
  const flag = (q.get('quick') ?? '').toLowerCase();
  const quick = ['1', 'true', 'evet'].includes(flag) || TODAY.includes(view);
  return { quick, path: quick ? null : Object.hasOwn(PATHS, view) ? PATHS[view] : null };
}
