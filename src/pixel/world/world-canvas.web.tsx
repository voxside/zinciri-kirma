// Piksel dünya (web). Beş ayrı katman: gökyüzü · bulut şeritleri · yer · su · canlı pikseller.
// Gökyüzü ve yer durağandır (dakikada bir boyanır). Bulutlar ekran kartında akıcı kayar (translate3d).
// Su, önceden üretilmiş kesintisiz bir kare döngüsüdür: kare tablosu tek bir translate3d animasyonuyla kayar.
// Canlı katman saydamdır; parlaklıklar yumuşak açılıp söner, hiçbir şey kare kare yanıp sönmez.

import { useEffect, useRef, useState } from 'react';

import { atmosphereAt } from '@/shared/atmosphere';
import { type RGB, type Sky, skyAt, skyDelta } from '@/shared/sky';
import { glassSky } from './glass-sky';
import { drawLife } from './life';
import { paintClouds, paintLand, paintSky, Raster, worldLayout } from './paint';
import { paintWater, WATER_FRAMES, WATER_MS, waterBox } from './water';
import type { WorldProps } from './world-props';
import { useWorldState, type WorldState } from './world-ready';

const FRAME_MS = 80;
/** Kare başına ilerleyen "zaman" (eski 110 ms'lik adımın karşılığı) */
const STEP = FRAME_MS / 110;
const TWEEN_MS = 70;
const ATLAS_COLS = 8;
const TILE = 24;

/**
 * Safari (iPhone/iPad dahil) hareket eden büyük katmana ekran boyutunda bellek ayırır; kare tablosunu kaydırmak
 * orada pahalıdır ve katman hiç çizilmeyebilir. Safari'de yalnızca su kutusu kadar küçük bir tuvale kopyalanır.
 */
const SAFARI = typeof navigator !== 'undefined' && /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg|Android/.test(navigator.userAgent);

const canvasOf = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
/** `rows`: yalnızca üstten bu kadar satır (bulutlar ufkun altına inmez) */
function toCanvas(r: Raster, rows = r.h): HTMLCanvasElement {
  const c = canvasOf(r.w, rows);
  c.getContext('2d')?.putImageData(new ImageData(r.data.slice(0, r.w * rows * 4), r.w, rows), 0, 0);
  return c;
}

/** Işığı yere uygular; saydam kalan gökyüzü bozulmaz. */
function shade(land: HTMLCanvasElement, light: RGB): HTMLCanvasElement {
  const c = canvasOf(land.width, land.height);
  const x = c.getContext('2d');
  if (!x) return land;
  x.drawImage(land, 0, 0);
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = `rgb(${light.map((v) => Math.round(v * 255)).join(',')})`;
  x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(land, 0, 0);
  return c;
}

/** Tuvali silmeden, tek seferde günceller; boyut yalnızca gerçekten değişince yazılır. */
function blit(el: HTMLCanvasElement | null, src: HTMLCanvasElement) {
  if (!el) return;
  if (el.width !== src.width || el.height !== src.height) {
    el.width = src.width;
    el.height = src.height;
  }
  const x = el.getContext('2d');
  if (!x) return;
  x.globalCompositeOperation = 'copy';
  x.drawImage(src, 0, 0);
}

const skyOf = (minute: number, glass: boolean): Sky => (glass ? glassSky(skyAt(minute), atmosphereAt(minute)) : skyAt(minute));
const hexRgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const FILL: React.CSSProperties = { position: 'absolute', left: 0, top: 0 };

export function WorldCanvas({ minute, glass, phase, progress, full, risk, live, still, colors }: WorldProps) {
  const box = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLCanvasElement>(null);
  const landRef = useRef<HTMLCanvasElement>(null);
  const waterRef = useRef<HTMLCanvasElement>(null);
  /** Safari: ışığa göre boyanmış kare tablosu (ekrana konmaz) */
  const sheet = useRef<HTMLCanvasElement | null>(null);
  const [atlas, setAtlas] = useState<HTMLCanvasElement | null>(null);
  const lifeRef = useRef<HTMLCanvasElement>(null);
  const far = useRef<(HTMLCanvasElement | null)[]>([]);
  const near = useRef<(HTMLCanvasElement | null)[]>([]);
  const [size, setSize] = useState<{ w: number; h: number; px: number } | null>(null);
  const [shown, setShown] = useState(minute);
  const clock = useRef(0);
  const skyNow = useRef<Sky>(skyOf(minute, glass));

  useEffect(() => () => useWorldState.setState({ state: 'off' }), []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let timer = 0;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      const px = width > 700 ? 4 : 3;
      setSize((s) => {
        const next = { w: Math.ceil(width / px), h: Math.ceil(height / px), px };
        // Telefonda klavye açılınca yükseklik değişir; manzara zıplamasın.
        if (s && s.w === next.w && s.px === next.px && next.h <= s.h) return s;
        return next;
      });
    };
    measure();
    // Pencere sürüklenirken her pikselde yeniden kurulmasın.
    const ro = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = window.setTimeout(measure, 180);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      clearTimeout(timer);
    };
  }, []);

  // Saat akınca ya da simülatörle değişince gökyüzü hedefe kademeli kayar.
  useEffect(() => {
    const d = skyDelta(shown, minute);
    if (Math.abs(d) < 0.5) return;
    const id = setTimeout(() => setShown(still || Math.abs(d) < 2 ? minute : (shown + d * 0.22 + 1440) % 1440), still ? 0 : TWEEN_MS);
    return () => clearTimeout(id);
  }, [minute, shown, still]);

  const palette = colors.join();
  const bloom = Math.round(progress * 10);

  // Durağan katmanlar
  useEffect(() => {
    if (!size) return;
    const L = worldLayout(size.w, size.h);
    const sky = skyOf(shown, glass);
    skyNow.current = sky;
    const area = (size.w * size.h) / 36000;
    blit(skyRef.current, toCanvas(paintSky(L, sky, { phase, rainbow: full && !risk })));
    const f = toCanvas(paintClouds(L, sky, 0, risk ? 1 : 0), L.horizon);
    const n = toCanvas(paintClouds(L, sky, 1, risk ? 1 : 0), L.horizon);
    for (const el of far.current) blit(el, f);
    for (const el of near.current) blit(el, n);
    blit(landRef.current, shade(landFor(size.w, size.h, Math.round((6 + bloom * 3) * area), palette.split(',').map(hexRgb)), sky.light));
    // Gerçekten boyandı mı: yerin en alt pikseli örtücü olmalı.
    let state: WorldState = 'failed';
    try {
      state = landRef.current?.getContext('2d')?.getImageData(size.w >> 1, size.h - 1, 1, 1).data[3] === 255 ? 'ok' : 'failed';
    } catch {
      /* tuval açılamadı */
    }
    useWorldState.setState({ state });
  }, [size, shown, glass, phase, bloom, full, risk, palette]);

  // Su kareleri: boyut başına bir kez, ekranı dondurmadan parça parça üretilir.
  useEffect(() => {
    if (!size) return;
    const key = `${size.w}x${size.h}`;
    if (waterCache?.key === key) {
      const ready = waterCache.canvas;
      const id = setTimeout(() => setAtlas(ready), 0);
      return () => clearTimeout(id);
    }
    const mask = cache?.mask;
    if (!mask) return;
    const L = worldLayout(size.w, size.h);
    const b = waterBox(L);
    const canvas = canvasOf(b.w * ATLAS_COLS, b.h * Math.ceil(WATER_FRAMES / ATLAS_COLS));
    const x = canvas.getContext('2d');
    if (!x) return;
    let n = 0;
    let id = 0;
    const step = () => {
      const until = performance.now() + 6;
      do {
        const r = paintWater(L, mask, n);
        x.putImageData(new ImageData(r.data, r.w, r.h), (n % ATLAS_COLS) * b.w, Math.floor(n / ATLAS_COLS) * b.h);
        n++;
      } while (n < WATER_FRAMES && performance.now() < until);
      if (n < WATER_FRAMES) id = window.setTimeout(step, 24);
      else {
        waterCache = { key, canvas };
        setAtlas(canvas);
      }
    };
    id = window.setTimeout(step, 60);
    return () => clearTimeout(id);
  }, [size]);

  // Kare tablosu ışığa göre boyanır (yalnızca saat ilerleyince).
  useEffect(() => {
    const el = waterRef.current;
    const frame = el?.parentElement;
    if (!el || !frame || !size) return;
    // Boyut değiştiyse yeni kareler hazır olana dek durağan yatak görünür.
    if (!atlas || waterCache?.canvas !== atlas || waterCache.key !== `${size.w}x${size.h}`) {
      frame.style.opacity = '0';
      return;
    }
    const lit = shade(atlas, skyOf(shown, glass).light);
    if (SAFARI) sheet.current = lit;
    else blit(el, lit);
    frame.style.opacity = '1';
  }, [atlas, size, shown, glass]);

  // Akış: tek animasyon, adım adım; ekran kartında çalışır. Durunca aynı karede bekler.
  useEffect(() => {
    const el = waterRef.current;
    if (!el || !size || !atlas) return;
    const b = waterBox(worldLayout(size.w, size.h));
    if (SAFARI) {
      const ctx = el.getContext('2d');
      if (!ctx) return;
      if (el.width !== b.w || el.height !== b.h) {
        el.width = b.w;
        el.height = b.h;
      }
      ctx.globalCompositeOperation = 'copy';
      let shownFrame = -1;
      let from: HTMLCanvasElement | null = null;
      const show = (n: number) => {
        const lit = sheet.current;
        if (!lit || (n === shownFrame && lit === from)) return;
        shownFrame = n;
        from = lit;
        ctx.drawImage(lit, (n % ATLAS_COLS) * b.w, Math.floor(n / ATLAS_COLS) * b.h, b.w, b.h, 0, 0, b.w, b.h);
      };
      show(0);
      if (!live || still) return;
      let raf = 0;
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        show(Math.floor(now / WATER_MS) % WATER_FRAMES);
      };
      raf = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(raf);
    }
    const steps = Array.from({ length: WATER_FRAMES + 1 }, (_, k) => {
      const n = k % WATER_FRAMES;
      return { transform: `translate3d(${-(n % ATLAS_COLS) * b.w * size.px}px, ${-Math.floor(n / ATLAS_COLS) * b.h * size.px}px, 0)`, easing: 'step-end' };
    });
    const run = el.animate(steps, { duration: WATER_FRAMES * WATER_MS, iterations: Infinity });
    if (!live || still) run.pause();
    return () => run.cancel();
  }, [atlas, size, live, still]);

  // Canlı katman
  useEffect(() => {
    const el = lifeRef.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx || !size) return;
    if (el.width !== size.w || el.height !== size.h) {
      el.width = size.w;
      el.height = size.h;
    }
    const L = worldLayout(size.w, size.h);
    const rgb = palette.split(',').map(hexRgb);
    // Binlerce küçük fillRect yerine tek piksel tamponu: çok daha ucuz.
    const buf = new Raster(size.w, size.h);
    const img = new ImageData(buf.data, size.w, size.h);
    // Yalnızca dokunulan karolar silinir ve ekrana gönderilir; boş alanın maliyeti yoktur.
    const cols = Math.ceil(size.w / TILE);
    const rows = Math.ceil(size.h / TILE);
    let now = new Uint8Array(cols * rows);
    let before = new Uint8Array(cols * rows);
    const dot = (x: number, y: number, c: RGB, alpha = 255) => {
      if (alpha <= 2 || x < 0 || y < 0 || x >= size.w || y >= size.h) return;
      now[Math.floor(x / TILE) + Math.floor(y / TILE) * cols] = 1;
      buf.set(x, y, c, alpha);
    };
    const draw = () => {
      [now, before] = [before, now];
      now.fill(0);
      for (let i = 0; i < before.length; i++) {
        if (!before[i]) continue;
        const x0 = (i % cols) * TILE;
        const y0 = Math.floor(i / cols) * TILE;
        const x1 = Math.min(size.w, x0 + TILE);
        for (let y = y0; y < Math.min(size.h, y0 + TILE); y++) buf.data.fill(0, (x0 + y * size.w) * 4, (x1 + y * size.w) * 4);
      }
      drawLife(dot, L, skyNow.current, clock.current, { progress, full, risk, colors: rgb });
      for (let i = 0; i < now.length; i++) {
        if (now[i] || before[i]) ctx.putImageData(img, 0, 0, (i % cols) * TILE, Math.floor(i / cols) * TILE, TILE, TILE);
      }
    };
    ctx.clearRect(0, 0, size.w, size.h);
    draw();
    if (!live || still) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < FRAME_MS || document.hidden) return;
      last = now;
      clock.current += STEP;
      draw();
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [size, progress, full, risk, live, still, palette]);

  const css = size ? { width: size.w * size.px, height: size.h * size.px } : { width: 0, height: 0 };
  const art: React.CSSProperties = { ...FILL, ...css, imageRendering: 'pixelated' };
  const wet = size ? waterBox(worldLayout(size.w, size.h)) : null;
  const beltH = size ? worldLayout(size.w, size.h).horizon * size.px : 0;
  const beltW = size ? (size.w + 48) * size.px : 0;
  const moving = live && !still;
  const belt = (refs: typeof far, seconds: number) => (
    <div style={{ ...FILL, width: beltW * 2, height: beltH, willChange: moving ? 'transform' : undefined, animation: moving ? `zk-belt ${seconds}s linear infinite` : undefined }}>
      {[0, 1].map((i) => (
        <canvas
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          style={{ position: 'absolute', left: beltW * i, top: 0, width: beltW, height: beltH, imageRendering: 'pixelated' }}
        />
      ))}
    </div>
  );

  return (
    <div ref={box} aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', transform: 'translate3d(0,0,0)' }}>
      <canvas ref={skyRef} style={art} />
      {belt(far, 520)}
      {belt(near, 300)}
      <canvas ref={landRef} style={art} />
      {wet && size ? (
        <div style={{ position: 'absolute', left: wet.x * size.px, top: wet.y * size.px, width: wet.w * size.px, height: wet.h * size.px, overflow: 'hidden', contain: 'strict', opacity: 0, transition: 'opacity 500ms ease' }}>
          <canvas
            ref={waterRef}
            style={{
              ...FILL,
              width: wet.w * size.px * (SAFARI ? 1 : ATLAS_COLS),
              height: wet.h * size.px * (SAFARI ? 1 : Math.ceil(WATER_FRAMES / ATLAS_COLS)),
              imageRendering: 'pixelated',
              ...(SAFARI ? { transform: 'translate3d(0,0,0)' } : { willChange: 'transform' }),
            }}
          />
        </div>
      ) : null}
      <canvas ref={lifeRef} style={art} />
    </div>
  );
}

// Yer pahalıdır ve saate bağlı değildir: son boyut için saklanır.
let cache: { key: string; canvas: HTMLCanvasElement; mask?: Uint8Array } | null = null;
let waterCache: { key: string; canvas: HTMLCanvasElement } | null = null;
function landFor(w: number, h: number, flowers: number, colors: RGB[]): HTMLCanvasElement {
  const key = `${w}x${h}:${flowers}:${colors.join('|')}`;
  if (cache?.key !== key) {
    const land = paintLand(worldLayout(w, h), { flowers, colors });
    cache = { key, canvas: toCanvas(land), mask: land.mask };
  }
  return cache.canvas;
}
