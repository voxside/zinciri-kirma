// Kutlama parçacıkları (web): tek tuval, yalnızca kutlama sürerken çalışır, sonra tamamen kaldırılır.
// body'ye taşınır ki açık panellerin de üstünde görünsün; dokunuşları engellemez.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { recentTap } from '@/lib/last-tap';
import { usePrefs } from '@/store/settings-store';
import { type CelebrationKind, useCelebration } from '@/lib/celebrate';
import { FxBurst, fxFor, type FxKind } from '@/glass/fx-burst';
import { CONFETTI } from '@/glass/wardrobe';
import { useLoadout } from '@/hooks/use-market';
import { useTheme } from '@/theme/theme-context';

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  life: number;
  round: boolean;
  /** Piksel görünümde dönmeyen, ızgaraya oturan kare */
  square: boolean;
}

const COUNT: Record<CelebrationKind, number> = { task: 16, goal: 60, saved: 70, day: 130 };
const LIFE: Record<CelebrationKind, number> = { task: 0.7, goal: 1.6, saved: 1.8, day: 2.4 };

export function Celebration() {
  const t = useTheme();
  const loadout = useLoadout();
  const confetti = loadout.confetti?.id;
  const theme = confetti && CONFETTI[confetti] ? confetti : null;
  const reduced = useReducedMotion();
  const { seq, kind } = useCelebration();
  const pixel = usePrefs().look === 'pixel';
  const canvas = useRef<HTMLCanvasElement>(null);
  const bits = useRef<Bit[]>([]);
  const raf = useRef(0);
  const lastSeq = useRef(seq);
  // Takılı efektin (konfeti, parıltı, aurora) tek seferlik patlaması
  const [burst, setBurst] = useState<{ seq: number; x: number; y: number; fx: FxKind[]; big: boolean } | null>(null);

  useEffect(() => {
    if (seq === lastSeq.current) return;
    lastSeq.current = seq;
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx || reduced) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    el.width = w * dpr;
    el.height = h * dpr;
    el.style.display = 'block';

    const recent = recentTap();
    const big = kind === 'day' || kind === 'saved';
    const ox = !big && recent ? recent.x : w / 2;
    const oy = !big && recent ? recent.y : h * 0.62;
    const fx = fxFor(loadout, kind);
    if (fx.length) {
      const at = { seq, x: ox, y: oy, fx, big };
      setTimeout(() => setBurst(at), 0);
      setTimeout(() => setBurst((b) => (b?.seq === seq ? null : b)), big ? 1900 : 1200);
    }
    const colors = theme
      ? CONFETTI[theme]
      : kind === 'saved'
        ? [t.silver, t.silverDeep, t.primary]
        : [t.accent, t.gold, t.goldDeep, t.primary, t.cat.call, t.cat.project];
    const speed = kind === 'task' ? 190 : kind === 'day' ? 620 : 480;

    for (let i = 0; i < COUNT[kind]; i++) {
      // Büyük kutlama yukarı doğru yelpaze, küçük olan her yöne.
      const a = kind === 'task' ? Math.random() * Math.PI * 2 : -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const v = speed * (0.35 + Math.random() * 0.65);
      bits.current.push({
        x: ox,
        y: oy,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        size: kind === 'task' ? 3 + Math.random() * 3 : 5 + Math.random() * 6,
        color: colors[i % colors.length],
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 14,
        life: LIFE[kind] * (0.7 + Math.random() * 0.3),
        round: !pixel && (kind === 'task' || i % 4 === 0),
        square: pixel,
      });
    }
    if (raf.current) return;

    let prev = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.034, (now - prev) / 1000);
      prev = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const drag = Math.pow(0.28, dt);
      bits.current = bits.current.filter((b) => (b.life -= dt) > 0 && b.y < window.innerHeight + 30);
      for (const b of bits.current) {
        b.vx *= drag;
        b.vy = b.vy * drag + 520 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.vr * dt;
        ctx.globalAlpha = Math.min(1, b.life / 0.4);
        ctx.fillStyle = b.color;
        if (b.square) {
          const u = Math.max(3, Math.round(b.size / 3) * 3);
          ctx.fillRect(Math.round(b.x / 3) * 3, Math.round(b.y / 3) * 3, u, u);
        } else if (b.round) {
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Dönen kâğıt: yükseklik dönüşle değişir (3B hissi)
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.rot);
          ctx.fillRect(-b.size / 2, (-b.size / 2) * Math.cos(b.rot * 2), b.size, b.size * Math.cos(b.rot * 2));
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
      if (bits.current.length) raf.current = requestAnimationFrame(frame);
      else {
        raf.current = 0;
        el.style.display = 'none';
      }
    };
    raf.current = requestAnimationFrame(frame);
  }, [seq, kind, reduced, t, pixel, theme, loadout]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  return createPortal(
    <>
      {burst ? (
        <div aria-hidden style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 99999 }}>
          <FxBurst key={burst.seq} fx={burst.fx} x={burst.x} y={burst.y} big={burst.big} />
        </div>
      ) : null}
      <canvas
      ref={canvas}
      aria-hidden
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 100000,
        display: 'none',
      }}
    />
    </>,
    document.body,
  );
}
