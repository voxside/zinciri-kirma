// Kırılan cam (web). Çatlak ve parçalar tek tuvalde; sahnedeki gerçek figürlerin kopyaları ekran kartında (transform) düşer
// ve yerde ters dönmüş, cansız yatar (efekt bitse de davet kartı kapanana dek orada kalırlar).
// Piksel sahnede aynı kırılma ızgaraya oturan opak karelerle çizilir. Efekt bitince tuval kaldırılır, geride çalışan hiçbir şey kalmaz.

import { useEffect, useRef, useState } from 'react';

import { haptic } from '@/lib/haptics';
import { RING_PX } from '@/pixel/pixel-ring';
import { crackCells, drawChunk, fillCracks, fracture, strokeCracks } from './fracture';

const CRACK_MS = 560;
const TOTAL_MS = 2500;
const GRAVITY = 1650;
const FALL_MS = 1250;

/** Sahnedeki halka; bulunamazsa ekranın ortası. */
function ringBox() {
  const r = document.getElementById('zk-ring')?.getBoundingClientRect();
  if (r && r.width > 40) return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width };
  const size = Math.min(260, window.innerWidth * 0.6);
  return { x: window.innerWidth / 2, y: window.innerHeight * 0.58, size };
}

/** Halkanın içindeki ve çevresindeki figürler */
const FIGURES = '#zk-kor, [id^="zk-pet-"], #zk-companion';

/**
 * Figürler çizildikleri yerde (halkanın kırpan, hizalayan kutularının içinde) düşemez. Her birinin birebir kopyası ekranın
 * üstündeki serbest katmana aynı konumda konur, aslı gizlenir ve kopya aşağı bırakılır: havada takla atar, `floor`
 * çizgisine yan yana düşer, ters döner ve hafifçe sekip öyle kalır. `onLanded`: yığının üst kenarı (ekran y).
 */
function dropFigures(layer: HTMLElement, floor: number, still: boolean, onLanded: (top: number) => void): () => void {
  const undo: (() => void)[] = [];
  const figs = [...document.querySelectorAll<HTMLElement>(FIGURES)].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width >= 4 && r.height >= 4;
  });
  const n = figs.length;
  const W = window.innerWidth;
  const spread = Math.min(92, (Math.min(W, 520) - 48) / Math.max(1, n));
  let top = floor;
  let last = 0;
  figs.forEach((el, i) => {
    const r = el.getBoundingClientRect();
    const copy = el.cloneNode(true) as HTMLElement;
    copy.removeAttribute('id');
    Object.assign(copy.style, { position: 'absolute', left: '0', top: '0', margin: '0', transform: 'none', width: `${r.width}px`, height: `${r.height}px` });
    const box = document.createElement('div');
    box.dataset.fallen = '1';
    Object.assign(box.style, { position: 'absolute', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, willChange: 'transform' });
    box.append(copy);
    layer.append(box);
    el.style.visibility = 'hidden';
    const side = i % 2 ? 1 : -1;
    const dx = W / 2 + (i - (n - 1) / 2) * spread - (r.left + r.width / 2);
    const dy = floor - r.bottom;
    const tilt = side * (7 + (i % 3) * 6);
    top = Math.min(top, floor - r.height);
    const delay = still ? 0 : CRACK_MS + i * 70;
    const duration = still ? 0 : FALL_MS;
    last = Math.max(last, delay + duration);
    const at = (x: number, y: number, deg: number, flip: number) => `translate3d(${x}px,${y}px,0) rotate(${deg}deg) scaleY(${flip})`;
    const run = box.animate(
      [
        { transform: at(0, 0, 0, 1), easing: 'cubic-bezier(0.2,0.7,0.4,1)' },
        { transform: at(dx * 0.15, -22, side * 14, 1), offset: 0.18, easing: 'cubic-bezier(0.55,0,0.95,0.55)' },
        { transform: at(dx, dy, tilt, -1), offset: 0.78, easing: 'ease-out' },
        { transform: at(dx, dy - 14, tilt * 0.6, -1), offset: 0.88, easing: 'ease-in' },
        { transform: at(dx, dy, tilt, -1) },
      ],
      { duration, delay, fill: 'both' },
    );
    undo.push(() => {
      run.cancel();
      box.remove();
      el.style.visibility = '';
    });
  });
  const landed = window.setTimeout(() => onLanded(top), last);
  return () => {
    clearTimeout(landed);
    undo.forEach((u) => u());
  };
}

export function Shatter({
  seed,
  onEnd,
  pixel = false,
  floor,
  still = false,
  onLanded,
}: {
  seed: string;
  onEnd: () => void;
  pixel?: boolean;
  /** Figürlerin düşüp yatacağı çizgi (ekran y) */
  floor: number;
  /** Hareket azaltıldı: cam efekti yok, figürler doğrudan yerde */
  still?: boolean;
  onLanded?: (top: number) => void;
}) {
  const [box] = useState(ringBox);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const end = useRef(onEnd);
  const land = useRef(onLanded);
  useEffect(() => {
    end.current = onEnd;
    land.current = onLanded;
  });
  // Bir kez: figürler düşer ve davet kartı kapanana dek yerde kalır.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => (layer.current ? dropFigures(layer.current, floor, still, (top) => land.current?.(top)) : undefined), []);

  useEffect(() => {
    if (still) {
      const id = window.setTimeout(() => end.current(), 0);
      return () => clearTimeout(id);
    }
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    const bail = window.setTimeout(() => end.current(), TOTAL_MS + 600);
    if (!el || !ctx) return () => clearTimeout(bail);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    const R = box.size * 0.4;
    const { hit, rays, shards } = fracture(R, seed);
    // Piksel: bir kare = halkanın bir sanat pikseli
    const cell = box.size / RING_PX;
    const cells = pixel ? crackCells(rays, cell, box.size / 2) : [];
    const dust = Array.from({ length: 46 }, () => {
      const a = Math.random() * Math.PI * 2;
      const v = 60 + Math.random() * 420;
      return { x: hit.x, y: hit.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 140, r: 0.8 + Math.random() * 1.9 };
    });
    let raf = 0;
    let t0 = 0;
    let prev = 0;
    let broke = false;
    haptic.tap();

    const frame = (now: number) => {
      if (!t0) t0 = prev = now;
      const t = now - t0;
      const dt = Math.min(0.034, (now - prev) / 1000);
      prev = now;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, el.width, el.height);
      ctx.setTransform(dpr, 0, 0, dpr, box.x * dpr, box.y * dpr);

      if (t < CRACK_MS) {
        // Kısa duraksamalı iki hamle: çıt… çatır
        const k = t < 180 ? (t / 180) * 0.4 : t < 300 ? 0.4 : 0.4 + ((t - 300) / (CRACK_MS - 300)) * 0.6;
        if (pixel) fillCracks(ctx, cells, cell, k);
        else strokeCracks(ctx, rays, k, 1);
      } else {
        if (!broke) {
          broke = true;
          haptic.tap();
        }
        const s = (t - CRACK_MS) / 1000;
        if (s < 0.2 && pixel) {
          ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - s / 0.2)})`;
          const half = Math.round((R * (0.5 + s * 3)) / cell) * cell;
          ctx.fillRect(hit.x - half, hit.y - half / 3, half * 2, (half / 3) * 2);
          ctx.fillRect(hit.x - half / 3, hit.y - half, (half / 3) * 2, half * 2);
        } else if (s < 0.2) {
          const g = ctx.createRadialGradient(hit.x, hit.y, 0, hit.x, hit.y, R * 1.25);
          g.addColorStop(0, `rgba(255,255,255,${0.75 * (1 - s / 0.2)})`);
          g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g;
          ctx.fillRect(-R * 1.4, -R * 1.4, R * 2.8, R * 2.8);
        }
        const bottom = h - box.y + 80;
        for (const p of shards) {
          p.vy += GRAVITY * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += p.vr * dt;
          if (p.y > bottom) continue;
          if (pixel) {
            drawChunk(ctx, p.x, p.y, cell * (2 + Math.floor(p.lit * 3)), cell, p.rot);
            continue;
          }
          // Dönerken yüzü parlayıp söner: hacim hissi
          const shine = 0.16 + 0.34 * Math.abs(Math.sin(p.rot * 1.3 + p.lit * 6));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.beginPath();
          ctx.moveTo(p.pts[0].x, p.pts[0].y);
          ctx.lineTo(p.pts[1].x, p.pts[1].y);
          ctx.lineTo(p.pts[2].x, p.pts[2].y);
          ctx.closePath();
          ctx.fillStyle = `rgba(226,244,255,${shine})`;
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = `rgba(255,255,255,${Math.max(0, 0.9 - s * 0.8)})`;
        ctx.beginPath();
        for (const p of dust) {
          p.vy += GRAVITY * 0.8 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (pixel) {
            ctx.rect(Math.round(p.x / cell) * cell, Math.round(p.y / cell) * cell, cell, cell);
            continue;
          }
          ctx.moveTo(p.x + p.r, p.y);
          ctx.arc(p.x, p.y, p.r, 0, 6.29);
        }
        ctx.fill();
      }

      if (t < TOTAL_MS) raf = requestAnimationFrame(frame);
      else {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, el.width, el.height);
        end.current();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(bail);
    };
  }, [box, seed, pixel, still]);

  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', pointerEvents: 'none' }} aria-hidden>
      <div ref={layer} style={{ position: 'absolute', inset: 0 }} />
      <canvas ref={canvas} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
    </div>
  );
}
