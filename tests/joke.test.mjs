import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JOKE_COOLDOWN_MS, JOKE_TEXT, shouldJoke } from '../src/shared/joke.ts';

test('iki tamamlama 2,5 sn içinde: şaka', () => {
  assert.equal(shouldJoke(10_000, 8_000, null), true);
  assert.equal(shouldJoke(10_000, 7_400, null), false);
  assert.equal(shouldJoke(10_000, null, null), false);
});

test('bekleme süresi: spam yok', () => {
  assert.equal(shouldJoke(20_000, 19_000, 15_000), false);
  assert.equal(shouldJoke(15_000 + JOKE_COOLDOWN_MS, 15_000 + JOKE_COOLDOWN_MS - 1000, 15_000), true);
});

test('metin', () => {
  assert.match(JOKE_TEXT, /^Umarım beni kandırmaya çalışmıyorsun, çünkü ben düşünceleri olmayan bir yapay zekâyım\.\.\.$/);
});
