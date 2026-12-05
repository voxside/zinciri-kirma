// Zayıf cihaz kararı ve piksel çatlak geometrisi.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { crackCells, fracture, holeCells, pixelCrackPaths } from '../src/components/fracture.ts';
import { isSlow } from '../src/shared/perf.ts';

const many = (n, ms) => Array.from({ length: n }, () => ms);

test('akıcı, Düşük Güç (30 kare/sn) ve kısa ölçüm yavaş sayılmaz', () => {
  assert.equal(isSlow(many(400, 16.7)), false);
  assert.equal(isSlow(many(240, 33.3)), false);
  assert.equal(isSlow(many(10, 200)), false, 'az örnekle karar verilmez');
  // Arada bir takılma sorun değil
  assert.equal(isSlow([...many(190, 16.7), ...many(10, 150)]), false);
});

test('20 kare/sn altı ya da sık uzun takılma yavaş sayılır', () => {
  assert.equal(isSlow(many(100, 60)), true);
  assert.equal(isSlow([...many(170, 16.7), ...many(30, 150)]), true);
});

test('piksel çatlak: aynı tohum aynı kareler, hepsi halkanın ızgarasında', () => {
  const size = 249;
  const cell = size / 83;
  const half = size / 2;
  const { rays } = fracture(size * 0.4, 'gun-2026-12-04');
  const a = crackCells(rays, cell, half);
  assert.deepEqual(crackCells(fracture(size * 0.4, 'gun-2026-12-04').rays, cell, half), a);
  assert.ok(a.length > 50);
  for (const c of a) {
    assert.ok(Math.abs(((c.x + half) / cell) - Math.round((c.x + half) / cell)) < 1e-9, 'x ızgarada');
    assert.ok(Math.abs(((c.y + half) / cell) - Math.round((c.y + half) / cell)) < 1e-9, 'y ızgarada');
    // Cam çizimdeki gibi ikinci halkanın ucu k=1 sonrasına düşer (animasyonda hiç belirmez, durağan çizimde görünür)
    assert.ok(c.k >= 0 && c.k < 1.2);
    assert.ok(Math.abs(c.x) <= half && Math.abs(c.y) <= half, 'halka kutusunun içinde');
  }
  // Kareler tekrarlanmaz; çatlak ilerledikçe kare sayısı artar
  assert.equal(new Set(a.map((c) => `${c.x},${c.y}`)).size, a.length);
  assert.ok(a.filter((c) => c.k <= 0.3).length < a.filter((c) => c.k <= 0.7).length);
  const holes = holeCells(rays, cell, half);
  assert.ok(holes.length > 20);
  assert.equal(new Set(holes.map((c) => `${c.x},${c.y}`)).size, holes.length);
  const p = pixelCrackPaths(size * 0.4, 'gun-2026-12-04', cell, half);
  assert.match(p.lines, /^M-?\d/);
  assert.notEqual(pixelCrackPaths(size * 0.4, 'baska-tohum', cell, half).lines, p.lines);
});
