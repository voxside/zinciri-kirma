import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canAddImage, fitSize, imagesSize, MAX_NOTE_IMAGES, packImages, parseImages } from '../src/shared/note-images.ts';

const img = (n = 10) => 'data:image/jpeg;base64,' + 'A'.repeat(n);

test('boyut sığdırma oranı korur, büyütmez', () => {
  assert.deepEqual(fitSize(1800, 900), { w: 900, h: 450 });
  assert.deepEqual(fitSize(600, 1200), { w: 450, h: 900 });
  assert.deepEqual(fitSize(300, 200), { w: 300, h: 200 });
  assert.deepEqual(fitSize(0, 10), { w: 0, h: 0 });
});

test('file_path paketleme gidiş-dönüş', () => {
  const list = [img(), img(20)];
  assert.deepEqual(parseImages(packImages(list)), list);
  assert.equal(packImages([]), null);
  assert.equal(packImages(undefined), null);
  assert.deepEqual(parseImages(null), []);
  assert.deepEqual(parseImages('notes/a.png'), []);
  assert.deepEqual(parseImages('[bozuk'), []);
  assert.deepEqual(parseImages(JSON.stringify(['javascript:alert(1)', img()])), [img()]);
  assert.equal(parseImages(JSON.stringify(Array(9).fill(img()))).length, MAX_NOTE_IMAGES);
});

test('sınırlar', () => {
  assert.equal(canAddImage([], 0, img()), 'ok');
  assert.equal(canAddImage(Array(MAX_NOTE_IMAGES).fill(img()), 0, img()), 'full');
  assert.equal(canAddImage([img(50)], 100, img(50), 200), 'space');
  assert.equal(imagesSize([{ images: [img(5)] }, { images: [img(5)], deletedAt: 'x' }]), img(5).length);
});
