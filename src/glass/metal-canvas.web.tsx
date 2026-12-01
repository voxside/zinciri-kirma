// Metal zincirin tuvali. Yalnızca girdisi değişince çizilir; halka ilerlerken birkaç düşük çözünürlüklü ara kare gösterilir.

import { useEffect, useRef } from 'react';

import { type ChainFrame, chainSupported, renderChain } from './chain-gl';

export { chainSupported };

export function MetalCanvas({ frame, still }: { frame: ChainFrame; still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const shown = useRef(frame.ring.progress);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = shown.current;
    const to = frame.ring.progress;
    let raf = 0;
    if (!still && Math.abs(to - from) > 0.004) {
      const start = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - start) / 620);
        const p = from + (to - from) * (1 - (1 - k) ** 3);
        shown.current = p;
        const ring = { ...frame.ring, progress: p, status: k < 1 && frame.ring.status === 'full' ? ('in_progress' as const) : frame.ring.status };
        renderChain(el, { ...frame, ring, dpr: k < 1 ? Math.min(1, frame.dpr) : frame.dpr });
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    } else {
      shown.current = to;
      renderChain(el, frame);
    }
    return () => cancelAnimationFrame(raf);
  }, [frame, still]);

  return <canvas ref={ref} aria-hidden style={{ position: 'absolute', left: 0, top: 0, width: frame.width, height: frame.height, pointerEvents: 'none' }} />;
}
