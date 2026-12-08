// Zorunlu hesap + ilk kurulum, eski örnek görev temizliği, uyku saatleri ve yeni liste sekmeleri.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { joinAccount } from '../src/shared/account-merge.ts';
import { DEFAULT_WINDOW, fishBehavior, greetingNow, isSleepTime, mainBehavior, NO_GREETS, parseHm, sleepWindow } from '../src/shared/aquarium.ts';
import { computeDay, isLegacySample, isPendingExample, LEGACY_SAMPLE_BEFORE } from '../src/shared/day-plan.ts';
import { CHAIN_RULE_TEXT, onboardSteps } from '../src/shared/onboarding.ts';
import { INTEREST_PICKS, PROJECT_PICKS, ROUTINE_PICKS, TASK_PICKS } from '../src/shared/quick-picks.ts';
import { speciesFor } from '../src/shared/pets.ts';
import { DEFAULT_PREFS, prefsOf } from '../src/shared/settings.ts';
import { groupOf, LIST_CATEGORY, listOf, TASK_LISTS } from '../src/types/models.ts';

const OLD = '2026-11-28T09:00:00.000Z';
let n = 0;
const task = (o = {}) => ({
  id: `t${++n}`,
  category: 'todo',
  title: 'Kendi işim',
  status: 'pending',
  source: 'manual',
  priority: 'medium',
  energyRequired: 'medium',
  planDate: '2026-12-05',
  isMinimum: false,
  createdAt: OLD,
  ...o,
});
// Eski sürümlerin her kurulumda eklediği, işaretsiz örnekler (birebir alanlarıyla)
const legacy = () => [
  task({ title: 'Günün en önemli işine 25 dk odaklan', priority: 'high', energyRequired: 'high', estMinutes: 25, isMinimum: true }),
  task({ title: '10 dakika yürüyüş', energyRequired: 'low', estMinutes: 10 }),
  task({ category: 'shopping', title: 'Süt', quantity: '1 lt', priority: 'low' }),
];

test('eski işaretsiz örnekler parmak iziyle tanınır; 3 kurulumun 3 kopyası da temizlenir', () => {
  const copies = [...legacy(), ...legacy(), ...legacy()];
  assert.equal(copies.filter(isPendingExample).length, 9);
  assert.ok(copies.every(isLegacySample));
  // Bekleyen eski örnek zincir hedefine sayılmaz
  assert.equal(computeDay(copies.filter((t) => t.category === 'todo'), false).targetPoints, 0);
});

test('kullanıcının kendi görevi örnek sanılmaz', () => {
  const [focus, walk, milk] = legacy();
  // Tamamlanan, düzenlenen, rutine bağlanan, başka listeye taşınan örnek kullanıcınındır
  assert.equal(isPendingExample({ ...focus, status: 'done' }), false);
  assert.equal(isPendingExample({ ...walk, title: '10 dakika yürüyüş yap' }), false);
  assert.equal(isPendingExample({ ...walk, estMinutes: 15 }), false);
  assert.equal(isPendingExample({ ...walk, ruleId: 'r1' }), false);
  assert.equal(isPendingExample({ ...walk, source: 'ai_chat' }), false);
  // Sonradan eklenen "Süt" (miktarı farklı ya da temizlik tarihinden sonra) silinmez
  assert.equal(isPendingExample({ ...milk, quantity: '2 lt' }), false);
  assert.equal(isPendingExample({ ...milk, quantity: undefined }), false);
  assert.equal(isPendingExample({ ...milk, createdAt: LEGACY_SAMPLE_BEFORE }), false);
  assert.equal(isPendingExample({ ...milk, createdAt: '2027-01-02T10:00:00Z' }), false);
  assert.equal(isPendingExample(task({ category: 'shopping', title: 'Süt' })), false);
});

test('yeni hesaba katılırken eski örnekler taşınmaz; boş hesapta bile', () => {
  const ids = { random: () => `n${++n}`, ruleInstance: (r, d) => `${r}@${d}`, classInstance: (b, d) => `${b}#${d}` };
  const local = { tasks: [...legacy(), task({ title: 'Faturayı öde' })], rules: [], blocks: [] };
  // Uygulama, katılımdan önce örnekleri ayıklar (sync.ts: hesapta veri varsa); joinAccount da hesapta veri varken atar
  const withData = joinAccount(local, { tasks: new Set(['x']), rules: new Set(), blocks: new Set() }, ids);
  assert.deepEqual(withData.tasks.map((t) => t.title), ['Faturayı öde']);
});

test('ilk kurulum adımları: yeni hesap hepsini, eski hesap yalnızca eksik adı görür', () => {
  const full = ['welcome', 'character', 'wake', 'sleep', 'interests', 'routine', 'task', 'rule'];
  assert.deepEqual(onboardSteps({ setupDone: false, hasData: false, name: 'Ada' }), full);
  assert.deepEqual(onboardSteps({ setupDone: false, hasData: false, name: '  ' }), ['welcome', 'name', ...full.slice(1)]);
  assert.deepEqual(onboardSteps({ setupDone: false, hasData: true, name: 'Ada' }), []);
  assert.deepEqual(onboardSteps({ setupDone: true, hasData: false, name: 'Ada' }), []);
  // Ad zorunlu: eski hesapta ad yoksa yalnızca ad sorulur
  assert.deepEqual(onboardSteps({ setupDone: true, hasData: true, name: '' }), ['name']);
});

test('hızlı seçimler: istenen rutin ve görev kısayolları', () => {
  assert.deepEqual(ROUTINE_PICKS.slice(0, 4).map((p) => p.label), ['İş', 'Okul', 'Diş fırçalama', 'Su içme']);
  assert.deepEqual(TASK_PICKS.slice(0, 5).map((p) => p.label), ['Yemek yapmak', 'Yürüyüş', 'Fotoğraf', 'Kitap', 'Günlük']);
  // Çeşitli şablonlar: tasarım/çizim, spor/yüzme/koşu, müzik, yazılım, kitap, yürüyüş, su/uyku, kendine bakım
  for (const l of ['Çizim', 'Tasarım', 'Koşu', 'Yüzme', 'Müzik', 'Yazılım', 'Kitap', 'Yürüyüş', 'Su içme', 'Uyku', 'Kendine bakım']) assert.ok(ROUTINE_PICKS.some((p) => p.label === l), l);
  for (const p of PROJECT_PICKS) assert.ok(p.hours > 0 && p.dueInDays > 0, p.label);
  // Her ilgi alanı önerisi bir su canlısına eşleşir
  for (const p of INTEREST_PICKS) assert.ok(speciesFor(p.title, ''), p.title);
  const labels = [...ROUTINE_PICKS, ...TASK_PICKS, ...PROJECT_PICKS, ...INTEREST_PICKS].map((p) => p.label);
  // Aramalar yalnızca Aranacaklar sekmesinden: hızlı önerilerde "Birini ara" yok.
  assert.equal([...TASK_PICKS, ...ROUTINE_PICKS].some((p) => /birini ara/i.test(p.label + p.title) || p.list === 'call'), false);
  for (const p of [...ROUTINE_PICKS, ...TASK_PICKS, ...PROJECT_PICKS, ...INTEREST_PICKS]) assert.match(p.color, /^#[0-9A-F]{6}$/i);
  for (const list of [ROUTINE_PICKS, TASK_PICKS, PROJECT_PICKS, INTEREST_PICKS]) assert.equal(new Set(list.map((p) => p.label)).size, list.length);
  assert.ok(labels.length > 30);
});

test('zincir kuralı metni uygulamadaki kurala uyar', () => {
  const text = CHAIN_RULE_TEXT.join(' ');
  assert.match(text, /Haftada bir gün kaçırma hakkın var/);
  assert.match(text, /susuz kal/);
  assert.match(text, /bütün birikimlerini/);
});

test('uyku penceresi kullanıcının saatlerine göre; gece yarısını aşabilir', () => {
  assert.equal(parseHm('07:30'), 7.5);
  assert.equal(parseHm('24:00'), null);
  assert.equal(parseHm('7.30'), null);
  assert.deepEqual(sleepWindow('bozuk', undefined), DEFAULT_WINDOW);
  const w = sleepWindow('00:30', '06:45');
  assert.equal(isSleepTime(0.25, w), false);
  assert.equal(isSleepTime(0.5, w), true);
  assert.equal(isSleepTime(6.7, w), true);
  assert.equal(isSleepTime(6.75, w), false);
  assert.equal(isSleepTime(23.9, w), false);
  const late = sleepWindow('22:00', '07:00');
  assert.equal(isSleepTime(22, late), true);
  assert.equal(isSleepTime(3, late), true);
  assert.equal(isSleepTime(7, late), false);
  // Varsayılan değişmedi: 23:00–08:00
  assert.deepEqual([22, 23, 7, 8].map((h) => isSleepTime(h)), [false, true, true, false]);
});

test('canlılar seçilen saatte uyur, uyanma saatinde Günaydın der', () => {
  const w = sleepWindow('22:00', '06:30');
  assert.equal(mainBehavior('happy', 22.1, false, w).mode, 'sleep');
  assert.equal(fishBehavior('happy', 6.4, false, w).mode, 'sleep');
  const awake = mainBehavior('happy', 6.5, false, w);
  assert.equal(awake.mode, 'swim');
  assert.deepEqual(greetingNow(awake, 6.5, '2026-12-05', '2026-12-04', NO_GREETS, w), { kind: 'morning', day: '2026-12-05' });
  assert.deepEqual(greetingNow(mainBehavior('happy', 21, false, w), 21, '2026-12-05', '2026-12-04', NO_GREETS, w), { kind: 'night', day: '2026-12-05' }, 'uykudan bir saat önce');
  // Varsayılanda 06:30 hâlâ uyku
  assert.equal(mainBehavior('happy', 6.5, false).mode, 'sleep');
});

test('ayarlar: saatler doğrulanır, bozuk değer varsayılana döner', () => {
  const at = '2026-12-05T10:00:00Z';
  assert.deepEqual([DEFAULT_PREFS.wakeTime, DEFAULT_PREFS.sleepTime, DEFAULT_PREFS.setupDone], ['08:00', '23:00', false]);
  const p = prefsOf({ wakeTime: { v: '06:15', at }, sleepTime: { v: '25:00', at }, setupDone: { v: true, at } });
  assert.deepEqual([p.wakeTime, p.sleepTime, p.setupDone], ['06:15', '23:00', true]);
});

test('liste sekmeleri: Rutin · Proje · Görev (Aranacak · Yapılacak · Alınacak), veritabanı türü değişmeden', () => {
  assert.equal(listOf({ category: 'todo', ruleId: 'r1' }), 'todo');
  assert.equal(listOf({ category: 'todo', sourceRef: 'class:abc' }), 'todo');
  assert.equal(listOf({ category: 'todo' }), 'task');
  assert.equal(listOf({ category: 'shopping' }), 'shopping');
  assert.equal(listOf({ category: 'call', ruleId: 'r2' }), 'call');
  assert.equal(listOf({ category: 'project' }), 'project');
  assert.deepEqual(TASK_LISTS, ['call', 'task', 'shopping']);
  assert.deepEqual(TASK_LISTS.map(groupOf), ['tasks', 'tasks', 'tasks']);
  assert.equal(LIST_CATEGORY.task, 'todo');
});
