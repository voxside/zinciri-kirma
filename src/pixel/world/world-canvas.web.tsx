// Piksel dünya (web): düşük çözünürlüklü tek tuval. Gökyüzü, bulut ve yer ayrı saklanır; dakikada bir yeniden boyanır,
// her karede yalnızca birleştirilir. Sayfa gizliyken, başka sekmedeyken ya da "hareketi azalt" açıkken döngü durur.

import { useEffect, useRef, useState } from 'react';

import { type RGB, skyAt, skyDelta } from '@/shared/sky';
import { drawLife } from './life';
import { paintClouds, paintLand, paintSky, type Raster, worldLayout } from './paint';
import type { WorldProps } from './world-props';

const FRAME_MS = 110;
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

const hexRgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

export function WorldCanvas({ minute, phase, progress, full, risk, live, still, colors }: WorldProps) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; px: number } | null>(null);
  const [shown, setShown] = useState(minute);
  const frame = useRef(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      const px = width > 700 ? 4 : 3;
      setSize((s) => {
        const next = { w: Math.ceil(width / px), h: Math.ceil(height / px), px };
        // Telefonda klavye açılınca yükseklik değişir; manzara zıplamasın diye yalnızca büyürken ya da en değişince yenilenir.
        if (s && s.w === next.w && s.px === next.px && next.h <= s.h) return s;
        return next;
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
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
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx || !size) return;
    el.width = size.w;
    el.height = size.h;
    const L = worldLayout(size.w, size.h);
    const sky = skyAt(shown);
    const rgb = palette.split(',').map(hexRgb);
    const bg = toCanvas(paintSky(L, sky, { phase, rainbow: full && !risk }));
    const far = toCanvas(paintClouds(L, sky, 0, risk ? 1 : 0));
    const near = toCanvas(paintClouds(L, sky, 1, risk ? 1 : 0));
    const area = (size.w * size.h) / 36000;
    const land = shade(landFor(size.w, size.h, Math.round((6 + bloom * 3) * area), rgb), sky.light);

    const dot = (x: number, y: number, c: RGB, alpha = 255) => {
      ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha / 255})`;
      ctx.fillRect(x, y, 1, 1);
    };
    const belt = (c: HTMLCanvasElement, speed: number) => {
      const off = Math.floor((frame.current * speed) % c.width);
      ctx.drawImage(c, -off, 0);
      ctx.drawImage(c, c.width - off, 0);
    };
    const draw = () => {
      const f = frame.current;
      ctx.drawImage(bg, 0, 0);
      belt(far, 0.035);
      belt(near, 0.08);
      ctx.drawImage(land, 0, 0);
      drawLife(dot, L, sky, f, { progress, full, risk, colors: rgb });
    };
    draw();
    if (!live || still) return;
    let id = 0;
    const loop = () => {
      if (!document.hidden) {
        frame.current++;
        draw();
      }
      id = window.setTimeout(() => requestAnimationFrame(loop), FRAME_MS);
    };
    id = window.setTimeout(loop, FRAME_MS);
    return () => clearTimeout(id);
  }, [size, shown, phase, progress, bloom, full, risk, live, still, palette]);

  return (
    <div ref={box} aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      <canvas
        ref={canvas}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: size ? size.w * size.px : 0,
          height: size ? size.h * size.px : 0,
          imageRendering: 'pixelated',
        }}
      />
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
