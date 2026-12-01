// Kırılan cam (web). Çatlak ve parçalar tek tuvalde; düşen figürler ekran kartında (transform) hareket eder.
// Efekt bitince tuval kaldırılır, geride çalışan hiçbir şey kalmaz.

import { useEffect, useRef, useState } from 'react';

import { PetArt } from '@/glass/creatures';
import { AccessoryArt, BaseKor, CompanionArt, RingFrame, WornKor } from '@/glass/wardrobe';
import { placedPets, usePets } from '@/hooks/use-pets';
import { haptic } from '@/lib/haptics';
import type { BaseFigure } from '@/shared/figures';
import type { MarketItem, Slot } from '@/shared/market';
import { fracture, strokeCracks } from './fracture';

const CRACK_MS = 560;
const TOTAL_MS = 2500;
const GRAVITY = 1650;

/** Sahnedeki halka; bulunamazsa ekranın ortası. */
function ringBox() {
  const r = document.getElementById('zk-ring')?.getBoundingClientRect();
  if (r && r.width > 40) return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width };
  const size = Math.min(260, window.innerWidth * 0.6);
  return { x: window.innerWidth / 2, y: window.innerHeight * 0.58, size };
}

/** Karakterin sahnedeki yeri (sıvıyla birlikte yükselip alçalır). */
function korCenter(box: { x: number; y: number; size: number }) {
  const r = document.getElementById('zk-kor')?.getBoundingClientRect();
  return r && r.width > 10 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: box.x, y: box.y };
}

export function Shatter({ worn, placed: figures, seed, onEnd }: { worn: Partial<Record<Slot, MarketItem>>; placed: BaseFigure[]; seed: string; onEnd: () => void }) {
  const [box] = useState(ringBox);
  const [at] = useState(() => korCenter(box));

  // Düşenlerin yerinde ikinci bir figür görünmesin; efekt bitince halka zaten boştur.
  useEffect(() => {
    const list = [...document.querySelectorAll<HTMLElement>('#zk-kor, [id^="zk-pet-"]')];
    for (const el of list) el.style.visibility = 'hidden';
    return () => {
      for (const el of list) el.style.visibility = '';
    };
  }, []);

  const canvas = useRef<HTMLCanvasElement>(null);
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  });

  useEffect(() => {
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
        strokeCracks(ctx, rays, k, 1);
      } else {
        if (!broke) {
          broke = true;
          haptic.tap();
        }
        const s = (t - CRACK_MS) / 1000;
        if (s < 0.2) {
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
  }, [box, seed]);

  const u = box.size / 83;
  const kor = 33.6 * u;
  const { character, accessory, companion, frame } = worn;
  // Halkadaki ilgi alanı petleri de camla birlikte düşer (onarılınca geri gelirler).
  const pets = usePets();
  const placed = [...pets, ...placedPets(figures, pets, 'sad')].slice(0, 4).map((p) => ({ id: p.interest.id, kind: p.kind }));
  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', pointerEvents: 'none' }} aria-hidden>
      {frame ? (
        <Falling x={box.x} y={box.y} size={box.size * 1.32} fade>
          <RingFrame id={frame.id} size={box.size * 1.32} />
        </Falling>
      ) : null}
      {companion ? (
        <Falling x={box.x - box.size / 2 + 4.5 * u} y={box.y - box.size / 2 + 6.5 * u} size={17 * u} delay={90} dx={-34} turn={-210}>
          <CompanionArt item={companion} size={17 * u} mood="sad" />
        </Falling>
      ) : null}
      <Falling x={at.x} y={at.y} size={kor} delay={40} dx={22} turn={150}>
        {character ? <WornKor item={character} mood="sad" size={kor} /> : <BaseKor mood="sad" size={kor} />}
      </Falling>
      {placed.map((p, i) => (
        <Falling key={p.id} x={box.x + (i % 2 ? 1 : -1) * (13 + 8 * (i < 2 ? 1 : 0)) * u} y={at.y - (i < 2 ? 0 : 17 * u)} size={12 * u} delay={70 + i * 45} dx={(i % 2 ? 1 : -1) * (30 + i * 9)} turn={(i % 2 ? 1 : -1) * (120 + i * 60)}>
          <PetArt pet={{ kind: p.kind, mood: 'worried' }} px={u} />
        </Falling>
      ))}
      {accessory && !character?.art ? (
        <Falling x={at.x} y={at.y} size={kor} delay={140} dx={58} turn={-300}>
          <AccessoryArt id={accessory.id} size={kor} />
        </Falling>
      ) : null}
      <canvas ref={canvas} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
    </div>
  );
}

/** Cam kırılınca küçük bir sıçrama, sonra hızlanarak ve dönerek ekranın altına düşüş. */
function Falling({ x, y, size, delay = 0, dx = 0, turn = 0, fade, children }: { x: number; y: number; size: number; delay?: number; dx?: number; turn?: number; fade?: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const drop = window.innerHeight - y + size;
    const run = fade
      ? el.animate([{ opacity: 0.45 }, { opacity: 0, transform: 'translate3d(0,0,0) scale(1.15)' }], { duration: 500, delay: CRACK_MS, fill: 'both', easing: 'ease-out' })
      : el.animate(
          [
            { transform: 'translate3d(0,0,0) rotate(0deg)', easing: 'cubic-bezier(0.2,0.7,0.4,1)' },
            { transform: `translate3d(${dx * 0.3}px,-18px,0) rotate(${turn * 0.12}deg)`, offset: 0.16, easing: 'cubic-bezier(0.55,0,0.95,0.55)' },
            { transform: `translate3d(${dx}px,${drop}px,0) rotate(${turn}deg)` },
          ],
          { duration: 1250, delay: CRACK_MS + delay, fill: 'both' },
        );
    return () => run.cancel();
  }, [y, size, delay, dx, turn, fade]);
  return (
    <div ref={ref} style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', willChange: 'transform' }}>
      {children}
    </div>
  );
}
