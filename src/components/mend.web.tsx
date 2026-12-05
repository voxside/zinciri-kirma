// Onarım (web): parçalar yerine uçar, çatlaklar dışarıdan içeri kapanır, halka bir kez parlar.
// Piksel sahnede parçalar opak kareler, çatlak ve ışık halkası ızgaraya oturan karelerdir.

import { useEffect, useRef } from 'react';

import { RING_PX } from '@/pixel/pixel-ring';
import { crackCells, drawChunk, fillCracks, fracture, strokeCracks } from './fracture';

const FLY_MS = 620;
const CLOSE_MS = 620;
const GLOW_MS = 760;
const TOTAL = FLY_MS + CLOSE_MS + GLOW_MS;
const ease = (k: number) => 1 - (1 - k) ** 3;

export function Mend({ size, left, top, seed, onEnd, pixel = false }: { size: number; left: number; top: number; seed: string; onEnd: () => void; pixel?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  });
  const pad = size * 0.3;
  const full = size + pad * 2;

  useEffect(() => {
    const el = ref.current;
    const ctx = el?.getContext('2d');
    const bail = window.setTimeout(() => end.current(), TOTAL + 600);
    if (!el || !ctx) return () => clearTimeout(bail);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    el.width = el.height = Math.round(full * dpr);
    const R = size * 0.4;
    const { rays, shards, hit } = fracture(R, seed);
    const cell = size / RING_PX;
    const cells = pixel ? crackCells(rays, cell, size / 2) : [];
    let raf = 0;
    let t0 = 0;
    const frame = (now: number) => {
      if (!t0) t0 = now;
      const t = now - t0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, el.width, el.height);
      ctx.setTransform(dpr, 0, 0, dpr, (full / 2) * dpr, (full / 2) * dpr);

      if (t < FLY_MS + CLOSE_MS) {
        const fly = ease(Math.min(1, t / FLY_MS));
        const shut = Math.max(0, Math.min(1, (t - FLY_MS) / CLOSE_MS));
        for (const s of shards) {
          const away = (1 - fly) * (0.35 + s.lit * 0.5);
          if (pixel) {
            ctx.globalAlpha = (0.35 + 0.65 * fly) * (1 - shut);
            drawChunk(ctx, s.x + s.vx * away, s.y + (Math.abs(s.vy) + 60) * away, cell * (2 + Math.floor(s.lit * 3)), cell, s.vr * away);
            ctx.globalAlpha = 1;
            continue;
          }
          ctx.save();
          ctx.translate(s.x + s.vx * away, s.y + (Math.abs(s.vy) + 60) * away);
          ctx.rotate(s.vr * away);
          ctx.beginPath();
          ctx.moveTo(s.pts[0].x, s.pts[0].y);
          ctx.lineTo(s.pts[1].x, s.pts[1].y);
          ctx.lineTo(s.pts[2].x, s.pts[2].y);
          ctx.closePath();
          ctx.fillStyle = `rgba(226,244,255,${(0.06 + 0.22 * fly) * (1 - shut)})`;
          ctx.fill();
          ctx.restore();
        }
        if (pixel) fillCracks(ctx, cells, cell, 1 - ease(shut));
        else strokeCracks(ctx, rays, 1 - ease(shut), 1);
        if (shut > 0 && !pixel) {
          const g = ctx.createRadialGradient(hit.x, hit.y, 0, hit.x, hit.y, R * 0.6);
          g.addColorStop(0, `rgba(160,255,240,${0.55 * shut})`);
          g.addColorStop(1, 'rgba(160,255,240,0)');
          ctx.fillStyle = g;
          ctx.fillRect(-R, -R, R * 2, R * 2);
        }
      } else {
        const k = Math.min(1, (t - FLY_MS - CLOSE_MS) / GLOW_MS);
        const a = Math.sin(Math.PI * Math.min(1, k * 1.15));
        if (pixel) {
          // Genişleyen ışık halkası: çember üzerindeki ızgara kareleri
          const r = size * 0.45 + size * 0.2 * ease(k);
          const thick = cell * (1 + Math.round(3 * k));
          ctx.fillStyle = `rgba(45,230,205,${0.75 * a})`;
          ctx.beginPath();
          const seen = new Set<string>();
          for (let ang = 0; ang < Math.PI * 2; ang += cell / (r * 2)) {
            const x = Math.round((Math.cos(ang) * r) / cell);
            const y = Math.round((Math.sin(ang) * r) / cell);
            if (seen.has(`${x},${y}`)) continue;
            seen.add(`${x},${y}`);
            ctx.rect(x * cell - thick / 2, y * cell - thick / 2, thick, thick);
          }
          ctx.fill();
          if (t < TOTAL) raf = requestAnimationFrame(frame);
          else end.current();
          return;
        }
        ctx.lineWidth = 5 + 16 * k;
        ctx.strokeStyle = `rgba(45,230,205,${0.6 * a})`;
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.45 + size * 0.2 * ease(k), 0, Math.PI * 2);
        ctx.stroke();
        const g = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 1.35);
        g.addColorStop(0, `rgba(255,255,255,${0.6 * a})`);
        g.addColorStop(0.6, `rgba(255,214,140,${0.28 * a})`);
        g.addColorStop(1, 'rgba(255,214,140,0)');
        ctx.fillStyle = g;
        ctx.fillRect(-full / 2, -full / 2, full, full);
      }
      if (t < TOTAL) raf = requestAnimationFrame(frame);
      else end.current();
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(bail);
    };
  }, [size, full, seed, pixel]);

  return <canvas ref={ref} aria-hidden style={{ position: 'absolute', left: left - pad, top: top - pad, width: full, height: full, pointerEvents: 'none', zIndex: 4 }} />;
}
