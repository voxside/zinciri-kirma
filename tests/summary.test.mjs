// Sabah metninin parçaları: brifingin konuşma metnine çevrilmesi ve tekrarlanan selamın atılması.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dropGreeting, MAX_BRIEF, morningSpeech, spokenBrief } from '../src/shared/summary.ts';

test('brifing: başlık ve ayrıntı tek temiz konuşma metni olur', () => {
  assert.equal(spokenBrief(null), '');
  assert.equal(
    spokenBrief({ headline: 'Sabah tamamen senin', body: '## Gün\n\nÖğleden sonra **stüdyo** 🎨\nİlgini bekleyen:\n- Takı\n- [Çizim](https://x.test)\n\nKolay gelsin!' }),
    'Sabah tamamen senin. Gün. Öğleden sonra stüdyo. İlgini bekleyen: Takı, Çizim. Kolay gelsin!',
  );
  assert.equal(spokenBrief({ headline: 'A — b.', body: '3. hafta 09:30-10:00' }), 'A — b. 3. hafta 09:30-10:00');
  assert.equal(spokenBrief({ headline: 'A', body: 'x'.repeat(20_000) }).length, MAX_BRIEF);
});

test('selam: brifingin kendi selamı ve adı atılır, cümlenin geri kalanı kalır', () => {
  assert.equal(dropGreeting('Günaydın Kerem! Bugün sakin.'), 'Bugün sakin.');
  assert.equal(dropGreeting('Günaydın, bugün yoğun bir gün.'), 'Bugün yoğun bir gün.');
  assert.equal(dropGreeting('İyi sabahlar Ayşe Nur. Önce spor.'), 'Önce spor.');
  assert.equal(dropGreeting('Merhaba! Plan hazır.'), 'Plan hazır.');
  assert.equal(dropGreeting('GÜNAYDIN. Su iç.'), 'Su iç.');
  assert.equal(dropGreeting('Günaydın.'), '');
  // Selamla başlamayan metin değişmez
  assert.equal(dropGreeting('Bugün günaydın demeyi unutma.'), 'Bugün günaydın demeyi unutma.');
  assert.equal(dropGreeting('Selamlar ve saygılar.'), 'Selamlar ve saygılar.');
});

test('sabah metni: tek selam, seri varsa söylenir, yoksa hiç anılmaz', () => {
  const base = { date: '2026-12-05', weekday: 'cumartesi', brief: { headline: 'Günaydın Kerem!', body: 'Bugün sakin.' }, tasks: [], classes: [], events: [] };
  const s = morningSpeech({ ...base, streak: 6 });
  assert.equal(s, 'Günaydın. Bugün 5 Aralık Cumartesi. Zincirin 6 gündür sağlam. Bugün sakin. Bugün için bekleyen görevin yok.');
  assert.equal((s.match(/Günaydın/g) ?? []).length, 1);
  assert.doesNotMatch(morningSpeech({ ...base, streak: 0 }), /Zincir/);
  assert.doesNotMatch(morningSpeech(base), /Zincir/);
});
