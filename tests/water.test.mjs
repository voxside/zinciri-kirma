// Su döngüsü: kesintisiz (son kare → ilk kare sıçramaz), taş ve çayıra taşmaz, her boyutta çalışır.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';

registerHooks({
  resolve(spec, ctx, next) {
    return spec.startsWith('.') && !path.extname(spec) && ctx.parentURL?.endsWith('.ts') ? next(`${spec}.ts`, ctx) : next(spec, ctx);
  },
});
const { paintLand, worldLayout } = await import('../src/pixel/world/paint.ts');
const { paintWater, WATER_FRAMES, waterBox } = await import('../src/pixel/world/water.ts');

const step = (a, b) => {
  let sum = 0;
  for (let i = 0; i < a.data.length; i += 4) sum += Math.abs(a.data[i] * a.data[i + 3] - b.data[i] * b.data[i + 3]) / 255;
  return sum / (a.data.length / 4);
};

for (const [w, h] of [[107, 207], [130, 281], [360, 225], [480, 270]]) {
  test(`su ${w}x${h}`, () => {
    const L = worldLayout(w, h);
    const { mask } = paintLand(L, { flowers: 8, colors: [[255, 0, 0]] });
    const b = waterBox(L);
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= h);
    assert.ok(mask.includes(1) && mask.includes(2));
    const frames = Array.from({ length: WATER_FRAMES }, (_, n) => paintWater(L, mask, n));
    const steps = frames.map((f, n) => step(f, frames[(n + 1) % WATER_FRAMES]));
    const inner = steps.slice(0, -1);
    // Döngü dikişi, içerideki adımlardan büyük değil
    assert.ok(steps.at(-1) <= Math.max(...inner) * 1.05, `dikiş ${steps.at(-1)} > ${Math.max(...inner)}`);
    assert.ok(Math.min(...steps) > 0.2, 'su akıyor');
    assert.ok(Math.max(...steps) < Math.min(...steps) * 2, 'hız düzgün');
    // Akış maskenin dışına yalnızca köpük, damla ve buhar olarak çıkar (tam örten piksel az)
    let solid = 0;
    let wet = 0;
    for (let y = 0; y < b.h; y++)
      for (let x = 0; x < b.w; x++) {
        const m = mask[x + b.x + (y + b.y) * w];
        if (m) wet++;
        else if (frames[0].data[(x + y * b.w) * 4 + 3] > 230) solid++;
      }
    assert.ok(solid < wet * 0.03, `taşan ${solid}/${wet}`);
    assert.deepEqual(frames[0].data, paintWater(L, mask, WATER_FRAMES).data);
  });
}
