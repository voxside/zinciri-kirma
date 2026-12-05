// Sabah metni: yalnızca tarih, günlük akış, güne özel işler ve brifingin haber bölümleri okunur.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { briefNews, MAX_BRIEF, morningSpeech } from '../src/shared/summary.ts';

// Sabah rutininin yazdığı türden brifing: görev özeti + haber bölümleri + ilgi alanları.
const BODY = [
  'Zinciri Kırma:',
  '- Seri 0 gün; bugün 2 iş bekliyor.',
  '- 18:22 Duş al, 21:00 Kitap',
  'Moda & tekstil:',
  "- [Biyobazlı deri](https://ornek.test/a) üretimi Avrupa'da büyüyor 🌱",
  '- Yeni geri dönüşüm elyafı tanıtıldı (https://ornek.test/b)',
  '- Üçüncü haber',
  '- Dördüncü haber okunmaz',
  '**Tasarım yarışmaları**',
  "- X Ödülü başvuruları 15 Ocak'a kadar açık",
  '## Yaklaşan defileler',
  '- Paris Moda Haftası: 2 Mart',
  'İlgini bekleyen:',
  '- Takı',
].join('\n');

test('haberler: yalnızca haber bölümleri, en çok 3 madde; bağlantı, biçim ve emoji atılır', () => {
  assert.deepEqual(briefNews(BODY), [
    { title: 'Moda & tekstil', items: ["Biyobazlı deri üretimi Avrupa'da büyüyor", 'Yeni geri dönüşüm elyafı tanıtıldı', 'Üçüncü haber'] },
    { title: 'Tasarım yarışmaları', items: ["X Ödülü başvuruları 15 Ocak'a kadar açık"] },
    { title: 'Yaklaşan defileler', items: ['Paris Moda Haftası: 2 Mart'] },
  ]);
  // Görev özeti ve ilgi alanları okunmaz; haber bölümü olmayan eski brifing boş döner.
  assert.deepEqual(briefNews('İlgini bekleyen:\n- Takı\nZinciri Kırma:\n- Spor'), []);
  assert.deepEqual(briefNews('Bugün sakin. Önce spor.'), []);
  // Başlık ve madde aynı satırda; boş bölüm atılır
  assert.deepEqual(briefNews('Gündem: Faiz sabit kaldı.\nHaberler:\n'), [{ title: 'Gündem', items: ['Faiz sabit kaldı.'] }]);
});

const base = { date: '2026-12-05', weekday: 'cumartesi', brief: null, flow: [], special: [] };

test('sabah metni: tarih, günlük akış, güne özel ve haberler; selam, seri ve görev özeti yok', () => {
  const s = morningSpeech({
    ...base,
    brief: { day: '2026-12-05', headline: 'Günaydın Kerem!', body: BODY },
    flow: [{ title: 'Duş al', time: '18:22' }, { title: 'Kitap 📚', time: '21:00' }],
    special: [{ title: 'Kumaş siparişi', time: null }],
  });
  assert.equal(
    s,
    'Bugün 5 Aralık Cumartesi. Günlük akışta 2 iş var: 18:22 Duş al ve 21:00 Kitap. Güne özel işlerin: Kumaş siparişi. ' +
      "Haberler. Moda ve tekstil: Biyobazlı deri üretimi Avrupa'da büyüyor. Yeni geri dönüşüm elyafı tanıtıldı. Üçüncü haber. " +
      "Tasarım yarışmaları: X Ödülü başvuruları 15 Ocak'a kadar açık. Yaklaşan defileler: Paris Moda Haftası: 2 Mart.",
  );
  assert.doesNotMatch(s, /Günaydın|Zincir|Takı|Seri/);
});

test('boş gün, haber dışı brifing, dünkü brifing ve uzun liste', () => {
  assert.equal(morningSpeech(base), 'Bugün 5 Aralık Cumartesi. Günlük akışta bekleyen iş yok.');
  // Haber bölümü olmayan brifing hiç okunmaz
  assert.equal(morningSpeech({ ...base, brief: { day: '2026-12-05', headline: 'Sakin', body: 'Bugün sakin.' } }), morningSpeech(base));
  // Alarm brifingden önce çaldıysa dünkünün haberleri
  assert.match(morningSpeech({ ...base, brief: { day: '2026-12-04', headline: 'x', body: 'Haberler:\n- Faiz sabit' } }), /Dünkü brifingten haberler\. Faiz sabit\.$/);
  const many = Array.from({ length: 15 }, (_, i) => ({ title: `G${i + 1}`, time: null }));
  const s = morningSpeech({ ...base, flow: many });
  assert.match(s, /Günlük akışta 15 iş var: G1, G2, .*G12 ve 3 iş daha\.$/);
  assert.doesNotMatch(s, /G13/);
  assert.equal(morningSpeech({ ...base, flow: [{ title: '  ', time: null }, { title: 'Tek', time: null }] }).endsWith('Günlük akışta 1 iş var: Tek.'), true);
  const long = 'Haberler:\n' + Array.from({ length: 3 }, () => `- ${'x'.repeat(6000)}`).join('\n');
  assert.equal(morningSpeech({ ...base, brief: { day: '2026-12-05', headline: 'x', body: long } }).length, MAX_BRIEF);
});
