// Kırılan cam (web). Çatlak ve parçalar tek tuvalde; düşen figürler ekran kartında (transform) hareket eder.
// Efekt bitince tuval kaldırılır, geride çalışan hiçbir şey kalmaz.

import { useEffect, useRef, useState } from 'react';

import { AccessoryArt, CompanionArt, RingFrame, WornKor } from '@/glass/wardrobe';
import { haptic } from '@/lib/haptics';
import type { MarketItem, Slot } from '@/shared/market';

const CRACK_MS = 560;
const TOTAL_MS = 2500;
const RAYS = 13;
const BANDS = [0, 0.3, 0.62, 1];
const GRAVITY = 1650;

interface Pt {
  x: number;
  y: number;
}
interface Shard {
  pts: Pt[];
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  lit: number;
}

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

/** Darbe noktasından çıkan kırık ışınlar ve aralarındaki cam parçaları. */
function fracture(R: number) {
  const hit = { x: -R * 0.16, y: -R * 0.12 };
  const rays = Array.from({ length: RAYS }, (_, i) => {
    const a = ((i + (Math.random() - 0.5) * 0.55) / RAYS) * Math.PI * 2;
    // Işının dairenin kenarına uzaklığı
    const b = hit.x * Math.cos(a) + hit.y * Math.sin(a);
    const far = -b + Math.sqrt(Math.max(0, b * b - (hit.x ** 2 + hit.y ** 2 - R * R)));
    return BANDS.map((k, n) => {
      const w = n === 0 || n === BANDS.length - 1 ? 0 : (Math.random() - 0.5) * 0.16;
      return { x: hit.x + Math.cos(a + w) * far * k, y: hit.y + Math.sin(a + w) * far * k };
    });
  });
  const shards: Shard[] = [];
  for (let i = 0; i < RAYS; i++) {
    const p = rays[i];
    const q = rays[(i + 1) % RAYS];
    for (let n = 0; n < BANDS.length - 1; n++) {
      const all = n === 0 ? [[p[0], p[1], q[1]]] : [[p[n], p[n + 1], q[n + 1]], [p[n], q[n + 1], q[n]]];
      for (const pts of all) {
        const cx = pts.reduce((s, v) => s + v.x, 0) / 3;
        const cy = pts.reduce((s, v) => s + v.y, 0) / 3;
        const d = Math.hypot(cx - hit.x, cy - hit.y) || 1;
        const v = 90 + Math.random() * 230;
        shards.push({
          pts: pts.map((s) => ({ x: s.x - cx, y: s.y - cy })),
          x: cx,
          y: cy,
          vx: ((cx - hit.x) / d) * v,
          vy: ((cy - hit.y) / d) * v - 120 - Math.random() * 130,
          rot: 0,
          vr: (Math.random() - 0.5) * 11,
          lit: Math.random(),
        });
      }
    }
  }
  return { hit, rays, shards };
}

export function Shatter({ worn, onEnd }: { worn: Partial<Record<Slot, MarketItem>>; onEnd: () => void }) {
  const [box] = useState(ringBox);
  const [at] = useState(() => korCenter(box));
  const falls = !!worn.character;

  // Düşen karakterin yerinde iki figür görünmesin: Kor, efekt bitince yerine gelir.
  useEffect(() => {
    const kor = falls ? document.getElementById('zk-kor') : null;
    if (!kor) return;
    kor.style.visibility = 'hidden';
    return () => {
      kor.style.visibility = '';
      kor.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });
    };
  }, [falls]);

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
    const { hit, rays, shards } = fracture(R);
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

    const strokeCracks = (k: number, alpha: number) => {
      ctx.lineCap = 'round';
      for (const [width, color] of [[3.2, `rgba(10,24,40,${0.28 * alpha})`], [1.3, `rgba(255,255,255,${0.95 * alpha})`]] as const) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.beginPath();
        for (const ray of rays) {
          ctx.moveTo(ray[0].x, ray[0].y);
          const reach = k * (ray.length - 1);
          for (let n = 1; n < ray.length; n++) {
            const part = Math.min(1, reach - (n - 1));
            if (part <= 0) break;
            ctx.lineTo(ray[n - 1].x + (ray[n].x - ray[n - 1].x) * part, ray[n - 1].y + (ray[n].y - ray[n - 1].y) * part);
          }
        }
        // Işınlar arası halkalar, çatlak oraya varınca
        for (const n of [1, 2]) {
          const part = Math.min(1, k * 3 - n - 0.4);
          if (part <= 0) continue;
          rays.forEach((ray, i) => {
            const to = rays[(i + 1) % rays.length][n];
            ctx.moveTo(ray[n].x, ray[n].y);
            ctx.lineTo(ray[n].x + (to.x - ray[n].x) * part, ray[n].y + (to.y - ray[n].y) * part);
          });
        }
        ctx.stroke();
      }
    };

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
        strokeCracks(k, 1);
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
  }, [box]);

  const u = box.size / 83;
  const kor = 33.6 * u;
  const { character, accessory, companion, frame } = worn;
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
      {character ? (
        <Falling x={at.x} y={at.y} size={kor} delay={40} dx={22} turn={150}>
          <WornKor item={character} mood="sad" size={kor} />
        </Falling>
      ) : null}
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
