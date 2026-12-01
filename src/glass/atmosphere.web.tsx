// Cam görünümün arka planı (web). Kare başına hiçbir şey yeniden boyanmaz: gökyüzü iki katmanın opaklığıyla,
// güneş/ay ve bulutlar yalnızca translate3d ile (ekran kartında) hareket eder. left/top ve filter canlandırılmaz.

import { usePathname } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useAppNow } from '@/lib/app-time';
import { useWorldState } from '@/pixel/world/world-ready';
import { atmosphereAt } from '@/shared/atmosphere';
import { moonPhase, skyAt, skyMinute } from '@/shared/sky';
import { usePrefs } from '@/store/settings-store';
import { useTheme } from '@/theme/theme-context';

const FILL: React.CSSProperties = { position: 'absolute', inset: 0 };
const FADE_MS = 1400;

export function Atmosphere() {
  const t = useTheme();
  const now = useAppNow();
  const moving = usePrefs().scenery;
  const reduced = useReducedMotion();
  const date = new Date(now);
  const minute = skyMinute(date.getHours() * 60 + date.getMinutes(), t.mode);
  const { mode, tone } = atmosphereAt(minute);
  const gradient = `linear-gradient(180deg, ${tone[0]} 0%, ${tone[1]} 52%, ${tone[2]} 100%)`;
  const sky = skyAt(minute);
  const body = mode === 'day' ? sky.sun : sky.moon;
  const phase = Math.round(moonPhase(date) * 40) / 40;
  // Yazı dolu sekmelerde gök cismi geri çekilir: ay ışığı beyaz yazıyı yutmasın.
  const home = usePathname() === '/';
  // Ana ekranda önünde piksel dünya varsa (Canlı arka plan) hiçbir şey çizmez.
  const covered = useWorldState().state === 'ok' && moving && home;
  const drift = moving && !reduced && !covered;

  return (
    <div aria-hidden style={{ ...FILL, overflow: 'hidden', pointerEvents: 'none', contain: 'strict', visibility: covered ? 'hidden' : 'visible', transition: covered ? 'visibility 0s linear 600ms' : undefined }}>
      <CrossFade background={gradient} />
      {mode === 'night' ? <Stars opacity={Math.max(0.15, sky.stars)} /> : null}
      <Orbit x={body?.x ?? 0.5} alt={body?.alt ?? -0.4} night={mode === 'night'} phase={phase} warm={tone[2]} dark={tone[1]} dim={home ? 1 : mode === 'night' ? 0.1 : 0.45} />
      <Clouds night={mode === 'night'} drift={drift} />
    </div>
  );
}

/** İki katman: yeni ton üstte belirir, sonra alttaki güncellenir. */
function CrossFade({ background }: { background: string }) {
  const [base, setBase] = useState(background);
  const [next, setNext] = useState<string | null>(null);
  if (background !== base && background !== next) setNext(background);
  useEffect(() => {
    if (!next) return;
    const id = setTimeout(() => {
      setBase(next);
      setNext(null);
    }, FADE_MS + 60);
    return () => clearTimeout(id);
  }, [next]);
  return (
    <>
      <div style={{ ...FILL, background: base }} />
      {next ? <div key={next} style={{ ...FILL, background: next, animation: `zk-fade ${FADE_MS}ms ease both`, willChange: 'opacity' }} /> : null}
    </>
  );
}

const DISC = 92;
const HALO = 520;

function Orbit({ x, alt, night, phase, warm, dark, dim }: { x: number; alt: number; night: boolean; phase: number; warm: string; dark: string; dim: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 390, h: 844 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const px = x * size.w;
  // Üst panel ile kartların arasındaki açık gökyüzünde kalır.
  const py = size.h * 0.6 - alt * size.h * 0.33;
  const shadow = Math.cos(phase * Math.PI * 2);
  const lit = phase < 0.5 ? 1 : -1;
  return (
    <div ref={box} style={{ ...FILL, opacity: dim, transition: 'opacity 500ms ease' }}>
      <div
        style={{
          position: 'absolute',
          left: -HALO / 2,
          top: -HALO / 2,
          width: HALO,
          height: HALO,
          transform: `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`,
          transition: `transform ${FADE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`,
          willChange: 'transform',
          background: night
            ? 'radial-gradient(circle, rgba(190,210,255,0.30) 0%, rgba(150,180,255,0.10) 28%, rgba(150,180,255,0) 62%)'
            : `radial-gradient(circle, rgba(255,252,235,0.95) 0%, rgba(255,240,200,0.55) 16%, ${warm}66 34%, rgba(255,255,255,0) 66%)`,
        }}>
        <div
          style={{
            position: 'absolute',
            left: (HALO - DISC) / 2,
            top: (HALO - DISC) / 2,
            width: DISC,
            height: DISC,
            borderRadius: '50%',
            overflow: 'hidden',
            background: night
              ? 'radial-gradient(circle at 38% 34%, #FFFFFF 0%, #E9EEF8 42%, #B9C4D8 100%)'
              : 'radial-gradient(circle at 42% 38%, #FFFFFF 0%, #FFF6D8 46%, #FFDF9A 100%)',
          }}>
          {night ? (
            <svg width={DISC} height={DISC} viewBox="-1 -1 2 2">
              {/* Evre gölgesi */}
              <path
                d={`M 0 -1 A 1 1 0 0 ${lit > 0 ? 0 : 1} 0 1 A ${Math.max(0.001, Math.abs(shadow)).toFixed(3)} 1 0 0 ${shadow * 1 > 0 === lit > 0 ? (lit > 0 ? 0 : 1) : lit > 0 ? 1 : 0} 0 -1 Z`}
                fill={dark}
                fillOpacity={0.93}
              />
            </svg>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const CLOUDS = [
  { top: '10%', w: 760, h: 220, s: 150, d: -30, o: 0.55 },
  { top: '30%', w: 980, h: 260, s: 210, d: -120, o: 0.42 },
  { top: '56%', w: 860, h: 300, s: 260, d: -60, o: 0.36 },
] as const;

function Clouds({ night, drift }: { night: boolean; drift: boolean }) {
  const c = night ? '150,175,225' : '255,255,255';
  const k = night ? 0.22 : 1;
  return (
    <>
      {CLOUDS.map((x, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            top: x.top,
            left: 0,
            width: x.w,
            height: x.h,
            opacity: x.o * k,
            background: `radial-gradient(ellipse 30% 40% at 34% 56%, rgba(${c},0.95), rgba(${c},0) 100%), radial-gradient(ellipse 28% 38% at 56% 44%, rgba(${c},0.9), rgba(${c},0) 100%), radial-gradient(ellipse 22% 30% at 74% 60%, rgba(${c},0.8), rgba(${c},0) 100%)`,
            transform: `translate3d(${(i * 23 - 20) % 60}vw, 0, 0)`,
            ...(drift ? { animation: `zk-drift ${x.s}s linear ${x.d}s infinite`, willChange: 'transform' } : {}),
          }}
        />
      ))}
    </>
  );
}

/** Yıldızlar bir kez, ekranın gerçek çözünürlüğünde çizilir. */
function Stars({ opacity }: { opacity: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const list = useMemo(() => Array.from({ length: 120 }, (_, i) => [rnd(i, 1), rnd(i, 2) ** 1.4, 0.35 + rnd(i, 3) * 0.95, 0.35 + rnd(i, 4) * 0.65] as const), []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const paint = () => {
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const [w, h] = [el.clientWidth, el.clientHeight];
      if (!w || !h) return;
      el.width = w * dpr;
      el.height = h * dpr;
      const ctx = el.getContext('2d');
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      for (const [x, y, r, a] of list) {
        ctx.globalAlpha = a;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(x * w, y * h * 0.75, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(el);
    return () => ro.disconnect();
  }, [list]);
  return <canvas ref={ref} style={{ ...FILL, width: '100%', height: '100%', opacity }} />;
}

const rnd = (i: number, s: number) => {
  const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
