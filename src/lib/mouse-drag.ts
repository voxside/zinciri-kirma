// Masaüstü (web): kaydırılan kutuyu fareyle tutup sürükleme. Dokunmatik ekran ve fare tekerleği tarayıcının kendi
// kaydırmasıyla çalışır; fare ise kaydırma kutusunu sürükleyemez, bu yardımcı onu ekler. Bırakınca kısa bir savrulma
// olur. Sürükleme bittikten hemen sonraki tıklama yutulur (sürüklerken altta kalan satır seçilmesin).

export interface DragOptions {
  /** Sürükleme başladı (kaydırma yakalama kapatılabilir) */
  onStart?: () => void;
  /** Bırakıldı; `velocity`: px/ms (kaydırma yönünde) */
  onEnd?: (velocity: number) => void;
  /** Bırakınca savrulma (varsayılan açık) */
  fling?: boolean;
}

export function mouseDrag(node: HTMLElement, axis: 'x' | 'y', opts: DragOptions = {}): () => void {
  const at = (e: PointerEvent) => (axis === 'y' ? e.clientY : e.clientX);
  const get = () => (axis === 'y' ? node.scrollTop : node.scrollLeft);
  const set = (v: number) => {
    if (axis === 'y') node.scrollTop = v;
    else node.scrollLeft = v;
  };
  let active = false;
  let moved = false;
  let start = 0;
  let base = 0;
  let lastP = 0;
  let lastT = 0;
  let vel = 0;

  const swallow = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
  };
  const down = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    active = true;
    moved = false;
    start = lastP = at(e);
    lastT = e.timeStamp;
    base = get();
    vel = 0;
  };
  const move = (e: PointerEvent) => {
    if (!active) return;
    const p = at(e);
    if (!moved) {
      if (Math.abs(p - start) < 4) return;
      moved = true;
      node.setPointerCapture?.(e.pointerId);
      node.style.cursor = 'grabbing';
      node.style.userSelect = 'none';
      opts.onStart?.();
    }
    e.preventDefault();
    set(base - (p - start));
    const dt = Math.max(1, e.timeStamp - lastT);
    vel = 0.7 * vel + 0.3 * ((lastP - p) / dt);
    lastP = p;
    lastT = e.timeStamp;
  };
  const up = (e: PointerEvent) => {
    if (!active) return;
    active = false;
    if (!moved) return;
    node.releasePointerCapture?.(e.pointerId);
    node.style.cursor = '';
    node.style.userSelect = '';
    node.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => node.removeEventListener('click', swallow, { capture: true }), 0);
    if (opts.fling !== false && Math.abs(vel) > 0.15) node.scrollBy({ [axis === 'y' ? 'top' : 'left']: vel * 220, behavior: 'smooth' });
    opts.onEnd?.(vel);
  };

  node.addEventListener('pointerdown', down);
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerup', up);
  node.addEventListener('pointercancel', up);
  return () => {
    node.removeEventListener('pointerdown', down);
    node.removeEventListener('pointermove', move);
    node.removeEventListener('pointerup', up);
    node.removeEventListener('pointercancel', up);
  };
}

/** RN ScrollView'un web'deki kaydırma kutusu (yoksa null) */
export function scrollNode(ref: unknown): HTMLElement | null {
  const r = ref as { getScrollableNode?: () => unknown } | null;
  const node = r?.getScrollableNode?.();
  return typeof HTMLElement !== 'undefined' && node instanceof HTMLElement ? node : null;
}
