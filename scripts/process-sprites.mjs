#!/usr/bin/env node
// Sprite kesimi: assets/raw/ içindeki 3x3 yeşil perdeli sayfaları (#00FF00) saydam, sıkı kırpılmış PNG'lere ayırır.
//
//   node scripts/process-sprites.mjs              → assets/sprites/*.png, assets/backgrounds/scene-master.webp
//   node scripts/process-sprites.mjs --preview x.png   → ayrıca koyu ve açık zeminde önizleme sayfası
//
// Yeşil perde silinirken yalnızca saf yeşil atılmaz:
// - Saydamlık, pikselin yeşil fazlasından yumuşak geçişle bulunur (parıltı ve kuyruk ışığı yarı saydam kalır).
// - Yarı saydam piksellerden perde rengi matematiksel olarak çıkarılır (renk "ayrıştırma"), yeşil karışmaz.
// - Kenar bandında yeşil kanal bastırılır: G = min(G, max(R, B)). (R+B)/2 sınırı sıcak renkleri (altın, güneş)
//   turuncuya kaydırdığı için daha yumuşak olan max(R, B) kullanılır; yeşil hare yine silinir.
// - Sonunda her sprite için kalan yeşil hare ölçülür ve yazdırılır (0'a yakın olmalı).
//
// Bağımlılıksız (yalnızca node:zlib, ./lib/png.mjs). Orijinal PNG'ler assets/raw/'a konup yeniden çalıştırılabilir.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodePng, encodePng } from './lib/png.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'assets/raw');
const OUT = path.join(ROOT, 'assets/sprites');
const BG_OUT = path.join(ROOT, 'assets/backgrounds');

/**
 * lo: bu kadar yeşil fazlasına kadar piksel tam opak sayılır. Nane/turkuaz gövdeli karakterlerde yüksek (gövde delinmesin),
 * parıltılı olanlarda düşük (ışık perdeye yumuşakça karışsın).
 * rotate: dikeye çevir (zincir halkası). pair: hücrede yan yana iki ayrı varlık.
 * aura: yeşil perdeye boyanmış ışık halesinin gerçek rengi. Yeşil karışmış piksellerde saydamlık bu renk bilinerek
 * çözülür (C = αF + (1-α)K, F bilinir) ve renk F'ye çekilir; yoksa yeşille karışan sarı ışık zeytin rengine döner
 * (güneş, altın halka, alev). Çiftlerde her birinin kendi halesi: auras.
 */
const SHEETS = {
  'sheet-characters.png': [
    [{ id: 'kor', lo: 52 }, { id: 'koz', lo: 52 }, { id: 'pink-fish', lo: 40 }],
    [{ id: 'blue-fish', lo: 14 }, { id: 'piksel', lo: 56 }, { id: 'boncuk', lo: 40 }],
    [{ id: 'nota', lo: 44 }, { id: 'bilge', lo: 12 }, { id: 'zipir', lo: 40 }],
  ],
  'sheet-accessories.png': [
    [{ id: 'hat-bucket', lo: 40 }, { id: 'scarf-orange', lo: 40 }, { id: 'glasses-round', lo: 22 }],
    [{ id: 'chain-link-base', lo: 30, rotate: true }, { id: 'chain-link-gold', lo: 12, rotate: true, aura: [255, 196, 92] }, { pair: ['kivil', 'pofuduk'], lo: 30, auras: [[255, 168, 76], null] }],
    [{ id: 'fx-confetti', lo: 46 }, { id: 'fx-sun-glow', lo: 8, aura: [255, 214, 128] }, { id: 'fx-aurora-ring', lo: 18 }],
  ],
};
/** Türetilenler: renk döndürme (CSS hue-rotate ile aynı matris) */
const DERIVED = [{ id: 'green-fish', from: 'pink-fish', hue: 150 }];

const PAD = 8;
const MAX = 320;
const EDGE = 3;

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

/** Perde rengi: sayfanın kenar piksellerinin ortancası */
function keyColor(img) {
  const { width: w, height: h, data } = img;
  const ch = [[], [], []];
  const take = (x, y) => {
    const i = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) ch[c].push(data[i + c]);
  };
  for (let x = 0; x < w; x += 2) {
    take(x, 1);
    take(x, h - 2);
  }
  for (let y = 0; y < h; y += 2) {
    take(1, y);
    take(w - 2, y);
  }
  return ch.map((v) => v.sort((a, b) => a - b)[v.length >> 1]);
}

/** Bir hücre bölgesinden saydam RGBA (düz alfa, Float32 0–255/0–1) */
function keyOut(img, rect, key, lo, aura) {
  const { width: W, data } = img;
  const { x0, y0, w, h } = rect;
  const kd = key[1] - Math.max(key[0], key[2]);
  const hi = kd * 0.9;
  const rgb = new Float32Array(w * h * 3);
  const a = new Float32Array(w * h);
  /** Ham yeşil fazlası (ayrıştırmadan önce): halede yeşille kirlenmiş pikselleri bulur */
  const gx = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = ((y0 + y) * W + x0 + x) * 4;
      const i = y * w + x;
      const r = data[s];
      const g = data[s + 1];
      const b = data[s + 2];
      const d = g - Math.max(r, b);
      gx[y * w + x] = d;
      let al = clamp(1 - (d - lo) / (hi - lo));
      if (aura && d > 0) {
        // Bilinen hale rengiyle çözüm: α = (C-K)·(F-K) / |F-K|²
        const fk = [aura[0] - key[0], aura[1] - key[1], aura[2] - key[2]];
        const t = ((r - key[0]) * fk[0] + (g - key[1]) * fk[1] + (b - key[2]) * fk[2]) / (fk[0] ** 2 + fk[1] ** 2 + fk[2] ** 2);
        const k = clamp(d / 30);
        al = al * (1 - k) + clamp(t) * k;
      }
      if (al < 0.03) al = 0;
      a[i] = al;
      if (aura && d > 0 && al > 0) {
        const k = clamp(d / 30);
        const un = [r, g, b].map((v, c) => (al < 1 ? clamp((v - (1 - al) * key[c]) / al, 0, 255) : v));
        for (let c = 0; c < 3; c++) rgb[i * 3 + c] = un[c] * (1 - k) + aura[c] * k;
      } else if (al > 0 && al < 1) {
        // Ayrıştırma: C = αF + (1-α)K → F = (C - (1-α)K) / α
        rgb[i * 3] = clamp((r - (1 - al) * key[0]) / al, 0, 255);
        rgb[i * 3 + 1] = clamp((g - (1 - al) * key[1]) / al, 0, 255);
        rgb[i * 3 + 2] = clamp((b - (1 - al) * key[2]) / al, 0, 255);
      } else {
        rgb[i * 3] = r;
        rgb[i * 3 + 1] = g;
        rgb[i * 3 + 2] = b;
      }
    }
  }
  // Kenar bandı: yarı saydam pikseller ve saydama EDGE pikselden yakın opaklar (sıkıştırmanın taşırdığı yeşil burada).
  const dist = new Int16Array(w * h).fill(32767);
  const queue = [];
  for (let i = 0; i < w * h; i++) {
    if (a[i] < 0.5) {
      dist[i] = 0;
      queue.push(i);
    }
  }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    if (dist[i] >= EDGE) continue;
    const x = i % w;
    const y = (i / w) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (dist[j] > dist[i] + 1) {
          dist[j] = dist[i] + 1;
          queue.push(j);
        }
      }
    }
  }
  for (let i = 0; i < w * h; i++) {
    if (!a[i]) continue;
    const band = a[i] < 1 ? 1 : dist[i] <= EDGE ? 1 - (dist[i] - 1) / (EDGE + 1) : 0;
    if (band <= 0) continue;
    const r = rgb[i * 3];
    const g = rgb[i * 3 + 1];
    const b = rgb[i * 3 + 2];
    const lim = Math.max(r, b);
    if (g > lim) rgb[i * 3 + 1] = g - (g - lim) * band;
  }
  return { w, h, rgb, a };
}

function bbox(s, x0 = 0, x1 = s.w) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < s.h; y++) {
    for (let x = x0; x < x1; x++) {
      if (s.a[y * s.w + x] > 0.03) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { minX, minY, maxX, maxY };
}

/** Sıkı kırpma + PAD boşluk */
function crop(s, b) {
  const w = b.maxX - b.minX + 1 + PAD * 2;
  const h = b.maxY - b.minY + 1 + PAD * 2;
  const rgb = new Float32Array(w * h * 3);
  const a = new Float32Array(w * h);
  for (let y = b.minY; y <= b.maxY; y++) {
    for (let x = b.minX; x <= b.maxX; x++) {
      const i = y * s.w + x;
      const j = (y - b.minY + PAD) * w + (x - b.minX + PAD);
      a[j] = s.a[i];
      rgb.set(s.rgb.subarray(i * 3, i * 3 + 3), j * 3);
    }
  }
  return { w, h, rgb, a };
}

/** İki varlığın arasındaki en boş sütun (orta bölgede) */
function splitColumn(s, b) {
  let best = -1;
  let bestSum = Infinity;
  const from = Math.round(b.minX + (b.maxX - b.minX) * 0.3);
  const to = Math.round(b.minX + (b.maxX - b.minX) * 0.7);
  for (let x = from; x <= to; x++) {
    let sum = 0;
    for (let y = 0; y < s.h; y++) sum += s.a[y * s.w + x];
    if (sum < bestSum) {
      bestSum = sum;
      best = x;
    }
  }
  return best;
}

/** Ağırlıklı ana eksen açısı (derece, 0 = yatay) */
function axisAngle(s) {
  let m = 0;
  let mx = 0;
  let my = 0;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const v = s.a[y * s.w + x];
    m += v;
    mx += v * x;
    my += v * y;
  }
  mx /= m;
  my /= m;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const v = s.a[y * s.w + x];
    xx += v * (x - mx) ** 2;
    yy += v * (y - my) ** 2;
    xy += v * (x - mx) * (y - my);
  }
  return (0.5 * Math.atan2(2 * xy, xx - yy) * 180) / Math.PI;
}

/** Çift doğrusal döndürme (önceden çarpılmış renkle, kenarda koyu hare olmaz) */
function rotate(s, deg) {
  const t = (deg * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  const w = Math.ceil(Math.abs(s.w * cos) + Math.abs(s.h * sin));
  const h = Math.ceil(Math.abs(s.w * sin) + Math.abs(s.h * cos));
  const rgb = new Float32Array(w * h * 3);
  const a = new Float32Array(w * h);
  const sample = (x, y, c) => {
    if (x < 0 || y < 0 || x >= s.w || y >= s.h) return 0;
    const i = y * s.w + x;
    return c < 0 ? s.a[i] : s.rgb[i * 3 + c] * s.a[i];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - w / 2;
      const dy = y - h / 2;
      const sx = cos * dx + sin * dy + s.w / 2 - 0.5;
      const sy = -sin * dx + cos * dy + s.h / 2 - 0.5;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      const mix = (c) =>
        sample(x0, y0, c) * (1 - fx) * (1 - fy) + sample(x0 + 1, y0, c) * fx * (1 - fy) + sample(x0, y0 + 1, c) * (1 - fx) * fy + sample(x0 + 1, y0 + 1, c) * fx * fy;
      const al = mix(-1);
      const j = y * w + x;
      a[j] = al < 0.01 ? 0 : al;
      if (a[j]) for (let c = 0; c < 3; c++) rgb[j * 3 + c] = clamp(mix(c) / al, 0, 255);
    }
  }
  return { w, h, rgb, a };
}

/** Alan ortalamasıyla küçültme (önceden çarpılmış renkle) */
function shrink(s, max) {
  const k = Math.max(s.w, s.h) / max;
  if (k <= 1) return s;
  const w = Math.round(s.w / k);
  const h = Math.round(s.h / k);
  const rgb = new Float32Array(w * h * 3);
  const a = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sa = 0;
      const sc = [0, 0, 0];
      let n = 0;
      for (let yy = Math.floor(y * k); yy < Math.min(s.h, Math.ceil((y + 1) * k)); yy++) {
        for (let xx = Math.floor(x * k); xx < Math.min(s.w, Math.ceil((x + 1) * k)); xx++) {
          const i = yy * s.w + xx;
          sa += s.a[i];
          for (let c = 0; c < 3; c++) sc[c] += s.rgb[i * 3 + c] * s.a[i];
          n++;
        }
      }
      const j = y * w + x;
      a[j] = sa / n;
      if (sa > 0) for (let c = 0; c < 3; c++) rgb[j * 3 + c] = sc[c] / sa;
    }
  }
  return { w, h, rgb, a };
}

/** CSS hue-rotate matrisi */
function hueRotate(s, deg) {
  const t = (deg * Math.PI) / 180;
  const c = Math.cos(t);
  const n = Math.sin(t);
  const m = [
    0.213 + c * 0.787 - n * 0.213, 0.715 - c * 0.715 - n * 0.715, 0.072 - c * 0.072 + n * 0.928,
    0.213 - c * 0.213 + n * 0.143, 0.715 + c * 0.285 + n * 0.14, 0.072 - c * 0.072 - n * 0.283,
    0.213 - c * 0.213 - n * 0.787, 0.715 - c * 0.715 + n * 0.715, 0.072 + c * 0.928 + n * 0.072,
  ];
  const rgb = new Float32Array(s.rgb.length);
  for (let i = 0; i < s.w * s.h; i++) {
    const [r, g, b] = s.rgb.subarray(i * 3, i * 3 + 3);
    for (let k = 0; k < 3; k++) rgb[i * 3 + k] = clamp(m[k * 3] * r + m[k * 3 + 1] * g + m[k * 3 + 2] * b, 0, 255);
  }
  return { ...s, rgb };
}

/** Kalan yeşil hare: görünür (α>0.1) piksellerde yeşilin kırmızı/maviyi 24'ten fazla aştığı oran (binde) */
function fringe(s) {
  let bad = 0;
  let seen = 0;
  for (let i = 0; i < s.w * s.h; i++) {
    if (s.a[i] <= 0.1 || s.a[i] >= 1) continue;
    seen++;
    if (s.rgb[i * 3 + 1] - Math.max(s.rgb[i * 3], s.rgb[i * 3 + 2]) > 24) bad++;
  }
  return seen ? Math.round((bad / seen) * 1000) : 0;
}

function toImage(s) {
  const data = new Uint8ClampedArray(s.w * s.h * 4);
  for (let i = 0; i < s.w * s.h; i++) {
    const al = Math.round(s.a[i] * 255);
    data[i * 4 + 3] = al;
    if (al) for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(s.rgb[i * 3 + c]);
  }
  return { width: s.w, height: s.h, data };
}

function save(id, s, report, derived = false) {
  const file = path.join(OUT, `${id}.png`);
  const png = encodePng(toImage(s));
  fs.writeFileSync(file, png);
  report.push({ id, w: s.w, h: s.h, kb: Math.round(png.length / 1024), hare: derived ? '-' : fringe(s) });
  return s;
}

function preview(sprites, file) {
  const cell = 200;
  const cols = 6;
  const rows = Math.ceil(sprites.length / cols) * 2;
  const W = cols * cell;
  const H = rows * cell;
  const data = new Uint8ClampedArray(W * H * 4);
  const fills = [[20, 25, 45], [236, 244, 247]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const band = Math.floor(y / cell) % 2;
    const f = fills[band];
    data.set([f[0], f[1], f[2], 255], (y * W + x) * 4);
  }
  sprites.forEach((s0, n) => {
    const s = shrink(s0, cell - 16);
    for (let band = 0; band < 2; band++) {
      const ox = (n % cols) * cell + ((cell - s.w) >> 1);
      const oy = (Math.floor(n / cols) * 2 + band) * cell + ((cell - s.h) >> 1);
      for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
        const i = y * s.w + x;
        const al = s.a[i];
        if (!al) continue;
        const j = ((oy + y) * W + ox + x) * 4;
        for (let c = 0; c < 3; c++) data[j + c] = data[j + c] * (1 - al) + s.rgb[i * 3 + c] * al;
      }
    }
  });
  fs.writeFileSync(file, encodePng({ width: W, height: H, data }));
}

function main() {
  const previewAt = process.argv.indexOf('--preview');
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(BG_OUT, { recursive: true });
  const report = [];
  const made = new Map();
  for (const [name, grid] of Object.entries(SHEETS)) {
    const file = path.join(RAW, name);
    if (!fs.existsSync(file)) {
      console.warn(`Eksik: assets/raw/${name} — atlandı`);
      continue;
    }
    const img = decodePng(fs.readFileSync(file));
    const key = keyColor(img);
    const cw = img.width / 3;
    const chh = img.height / 3;
    grid.forEach((row, r) =>
      row.forEach((spec, c) => {
        const rect = { x0: Math.round(c * cw), y0: Math.round(r * chh), w: Math.round((c + 1) * cw) - Math.round(c * cw), h: Math.round((r + 1) * chh) - Math.round(r * chh) };
        const cut = keyOut(img, rect, key, spec.lo, spec.aura);
        const b = bbox(cut);
        if (!b) throw new Error(`${name} [${r},${c}] boş`);
        if (spec.pair) {
          const mid = splitColumn(cut, b);
          spec.pair.forEach((id, k) => {
            const own = spec.auras?.[k] ? keyOut(img, rect, key, spec.lo, spec.auras[k]) : cut;
            const part = bbox(own, k ? mid : 0, k ? own.w : mid);
            made.set(id, save(id, shrink(crop(own, part), MAX), report));
          });
          return;
        }
        let s = crop(cut, b);
        if (spec.rotate) {
          s = rotate(s, 90 - axisAngle(s));
          s = crop(s, bbox(s));
        }
        made.set(spec.id, save(spec.id, shrink(s, MAX), report));
      }),
    );
  }
  for (const d of DERIVED) if (made.has(d.from)) made.set(d.id, save(d.id, hueRotate(made.get(d.from), d.hue), report, true));

  // Arka plan: webp varsa olduğu gibi (zaten sıkıştırılmış); yoksa PNG kopyalanır.
  const webp = path.join(RAW, 'bg-scene-master.webp');
  const png = path.join(RAW, 'bg-scene-master.png');
  if (fs.existsSync(webp)) fs.copyFileSync(webp, path.join(BG_OUT, 'scene-master.webp'));
  else if (fs.existsSync(png)) {
    fs.copyFileSync(png, path.join(BG_OUT, 'scene-master.png'));
    console.warn('Arka plan PNG olarak kopyalandı; webp\'ye çevirip assets/raw/bg-scene-master.webp olarak koyun.');
  }

  console.table(report);
  const worst = Math.max(...report.filter((r) => r.hare !== '-').map((r) => r.hare));
  console.log(worst <= 5 ? `Yeşil hare: en çok binde ${worst} (temiz)` : `UYARI: yeşil hare binde ${worst}`);
  if (previewAt > 0) preview([...made.values()], process.argv[previewAt + 1]);
}

main();
