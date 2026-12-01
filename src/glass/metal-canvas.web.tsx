// Metal zincirin tuvali. Her zaman tam çözünürlükte ve yalnızca İÇERİK değişince çizilir. Yeni hal, eskisinin
// üzerinde yumuşakça belirir: ekranda hiçbir an boş ya da bulanık kare kalmaz.

import { useEffect, useRef } from 'react';

import { type ChainFrame, chainSupported, renderChain } from './chain-gl';

export { chainSupported };

const FADE_MS = 520;

/** Görünümü değiştirmeyen küçük farklar yeniden çizim sayılmaz. */
const keyOf = (f: ChainFrame) =>
  JSON.stringify([
    f.width,
    f.height,
    f.dpr,
    f.cx,
    f.links.map((l) => [l.cy, l.le, l.r, l.w, l.angle, l.state, Math.round(l.energy * 20)].map((v) => (typeof v === 'number' ? Math.round(v * 100) : v))),
    [f.ring.cy, f.ring.r, f.ring.w].map((v) => Math.round(v * 10)),
    Math.round(f.ring.progress * 200),
    f.ring.status,
    f.light.map((v) => Math.round(v * 20)),
    f.skyTop.concat(f.skyLow).map((v) => Math.round(v * 24)),
    f.night,
    f.b,
  ]);

export function MetalCanvas({ frame, still }: { frame: ChainFrame; still: boolean }) {
  const a = useRef<HTMLCanvasElement>(null);
  const b = useRef<HTMLCanvasElement>(null);
  /** Üstte görünen tuval */
  const top = useRef<'a' | 'b' | null>(null);
  const drawn = useRef({ key: '', size: '' });
  const key = keyOf(frame);

  useEffect(() => {
    if (drawn.current.key === key) return;
    const size = `${frame.width}x${frame.height}`;
    let raf = 0;
    // İlk boyamayı bekletmemek için çizim bir sonraki kareye bırakılır.
    raf = requestAnimationFrame(() => {
      const next = top.current === 'a' ? 'b' : 'a';
      const el = next === 'a' ? a.current : b.current;
      const old = next === 'a' ? b.current : a.current;
      if (!el || !old || !renderChain(el, frame)) return;
      // Boyut değiştiyse eski görüntü yanlış yerdedir: geçiş yapılmaz, anında değişir.
      const instant = still || (drawn.current.size !== '' && drawn.current.size !== size);
      drawn.current = { key, size };
      top.current = next;
      el.style.zIndex = '2';
      old.style.zIndex = '1';
      el.getAnimations().forEach((x) => x.cancel());
      old.getAnimations().forEach((x) => x.cancel());
      el.style.opacity = '1';
      if (instant) {
        old.style.opacity = '0';
        return;
      }
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: 'ease-in-out' });
      // Alttaki, üstteki tam belirene kadar durur; sonra gizlenir (çift gölge kalmasın).
      old.animate([{ opacity: old.style.opacity || 0 }, { opacity: old.style.opacity || 0, offset: 0.6 }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease-in-out' });
      old.style.opacity = '0';
    });
    return () => cancelAnimationFrame(raf);
    // İçerik anahtarı aynıysa yeni nesne gelse de çizilmez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, still]);

  const style: React.CSSProperties = { position: 'absolute', left: 0, top: 0, width: frame.width, height: frame.height, pointerEvents: 'none', opacity: 0 };
  return (
    <>
      <canvas ref={a} aria-hidden style={style} />
      <canvas ref={b} aria-hidden style={style} />
    </>
  );
}
