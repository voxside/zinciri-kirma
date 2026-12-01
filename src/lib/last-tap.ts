// Son dokunulan nokta (web): küçük kutlama ve uçan puan parmağın olduğu yerden çıkar.

let tap: { x: number; y: number; at: number } | null = null;
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener(
    'pointerdown',
    (e) => {
      tap = { x: e.clientX, y: e.clientY, at: performance.now() };
    },
    { passive: true, capture: true },
  );
}

export const recentTap = (): { x: number; y: number } | null => (tap && performance.now() - tap.at < 1500 ? tap : null);
