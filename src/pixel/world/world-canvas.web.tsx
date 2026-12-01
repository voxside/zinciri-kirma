// Piksel dünya (web). Dört ayrı katman: gökyüzü · bulut şeritleri · yer · canlı pikseller.
// Gökyüzü ve yer durağandır (dakikada bir boyanır). Bulutlar ekran kartında akıcı kayar (translate3d).
// Canlı katman saydamdır; parlaklıklar yumuşak açılıp söner, hiçbir şey kare kare yanıp sönmez.

import { useEffect, useRef, useState } from 'react';

import { atmosphereAt } from '@/shared/atmosphere';
import { type RGB, type Sky, skyAt, skyDelta } from '@/shared/sky';
import { glassSky } from './glass-sky';
import { drawLife } from './life';
import { paintClouds, paintLand, paintSky, Raster, worldLayout } from './paint';
import type { WorldProps } from './world-props';

const FRAME_MS = 80;
/** Kare başına ilerleyen "zaman" (eski 110 ms'lik adımın karşılığı) */
const STEP = FRAME_MS / 110;
const TWEEN_MS = 70;

const canvasOf = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
function toCanvas(r: Raster): HTMLCanvasElement {
  const c = canvasOf(r.w, r.h);
  c.getContext('2d')?.putImageData(new ImageData(r.data, r.w, r.h), 0, 0);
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
  const lifeRef = useRef<HTMLCanvasElement>(null);
  const far = useRef<(HTMLCanvasElement | null)[]>([]);
  const near = useRef<(HTMLCanvasElement | null)[]>([]);
  const [size, setSize] = useState<{ w: number; h: number; px: number } | null>(null);
  const [shown, setShown] = useState(minute);
  const clock = useRef(0);
  const skyNow = useRef<Sky>(skyOf(minute, glass));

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
    const f = toCanvas(paintClouds(L, sky, 0, risk ? 1 : 0));
    const n = toCanvas(paintClouds(L, sky, 1, risk ? 1 : 0));
    for (const el of far.current) blit(el, f);
    for (const el of near.current) blit(el, n);
    blit(landRef.current, shade(landFor(size.w, size.h, Math.round((6 + bloom * 3) * area), palette.split(',').map(hexRgb)), sky.light));
  }, [size, shown, glass, phase, bloom, full, risk, palette]);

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
    const dot = (x: number, y: number, c: RGB, alpha = 255) => {
      if (alpha > 2) buf.set(x, y, c, alpha);
    };
    const draw = () => {
      buf.data.fill(0);
      drawLife(dot, L, skyNow.current, clock.current, { progress, full, risk, colors: rgb });
      ctx.putImageData(img, 0, 0);
    };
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
  const beltW = size ? (size.w + 48) * size.px : 0;
  const moving = live && !still;
  const belt = (refs: typeof far, seconds: number) => (
    <div style={{ ...FILL, width: beltW * 2, height: css.height, willChange: moving ? 'transform' : undefined, animation: moving ? `zk-belt ${seconds}s linear infinite` : undefined }}>
      {[0, 1].map((i) => (
        <canvas
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          style={{ position: 'absolute', left: beltW * i, top: 0, width: beltW, height: css.height, imageRendering: 'pixelated' }}
        />
      ))}
    </div>
  );

  return (
    <div ref={box} aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      <canvas ref={skyRef} style={art} />
      {belt(far, 520)}
      {belt(near, 300)}
      <canvas ref={landRef} style={art} />
      <canvas ref={lifeRef} style={art} />
    </div>
  );
}

// Yer pahalıdır ve saate bağlı değildir: son boyut için saklanır.
let cache: { key: string; canvas: HTMLCanvasElement } | null = null;
function landFor(w: number, h: number, flowers: number, colors: RGB[]): HTMLCanvasElement {
  const key = `${w}x${h}:${flowers}:${colors.join('|')}`;
  if (cache?.key !== key) cache = { key, canvas: toCanvas(paintLand(worldLayout(w, h), { flowers, colors })) };
  return cache.canvas;
}
