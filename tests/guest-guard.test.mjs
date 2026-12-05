// Misafir kilidi: hesapsız kişi veri değiştiremez, kayıt penceresi açılır. Kilidin depolara bağlandığı tek nokta.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { allowAction, installGuestGuard, isGuestLocked } from '../src/lib/guest-guard.ts';

test('kilit kurulmadıysa her işlem serbest; misafirde işlem durur ve pencere açılır', () => {
  assert.equal(allowAction(), true);
  let guest = true;
  let opened = 0;
  installGuestGuard(() => guest, () => opened++);
  assert.equal(isGuestLocked(), true);
  assert.equal(opened, 0, 'yalnızca bakmak pencereyi açmaz');
  assert.equal(allowAction(), false);
  assert.equal(opened, 1);
  guest = false;
  assert.equal(allowAction(), true);
  assert.equal(opened, 1);
});

test('kullanıcı işlemleri kilitli; senkron ve gün dönümü kilide takılmaz', () => {
  const src = fs.readFileSync(new URL('../src/store/app-store.ts', import.meta.url), 'utf8');
  const map = src.slice(src.indexOf('const ACTIONS: Record<ActionName'), src.indexOf('};', src.indexOf('const ACTIONS: Record<ActionName')));
  const kind = (name) => new RegExp(`(?:^|\\s)${name}: '(user|system)'`).exec(map)?.[1];
  for (const a of ['addTask', 'toggleTask', 'updateTask', 'deleteTask', 'addInterest', 'saveNote', 'addClasses', 'setMvdMode']) assert.equal(kind(a), 'user', a);
  for (const a of ['rollover', 'setSyncState', 'resetForAccount', 'resetSyncCursors']) assert.equal(kind(a), 'system', a);
  assert.match(src, /persist\(\s*\(set, get\) => guardActions\(\{/, 'depo kurulurken işlemler kilide bağlanır');
  // Ayar deposunda satın alma, pet ve sandık kilitli; zincir kırılınca yapılan otomatik temizlik değil.
  const settings = fs.readFileSync(new URL('../src/store/settings-store.ts', import.meta.url), 'utf8');
  assert.match(settings, /function change\(patch: \(at: string\) => SettingsMap, user = true\) \{\n\s+if \(isTimeTraveling\(\) \|\| \(user && !allowAction\(\)\)\) return;/);
  assert.match(settings, /export function choosePet[^{]+\{\n\s+if \(isTimeTraveling\(\) \|\| !allowAction\(\)\) return;/);
  assert.match(settings, /export function openChest[^{]+\{\n\s+if \(isTimeTraveling\(\) \|\| !allowAction\(\)\) return;/);
  assert.match(settings, /\]\)\), false\);\n\}/, 'clearEquipped kilide takılmaz');
});
