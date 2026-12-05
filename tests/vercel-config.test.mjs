// vercel.json'daki işlev ayarları silinmiş bir dosyayı gösterirse Vercel derlemeyi durdurur.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));

test('vercel.json işlevleri var olan dosyaları gösterir', () => {
  for (const path of Object.keys(config.functions ?? {})) {
    assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), `${path} yok`);
    assert.ok(!path.split('/').pop().startsWith('_'), `${path} uç nokta değil`);
  }
});
