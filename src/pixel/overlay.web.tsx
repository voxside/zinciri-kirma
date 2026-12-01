import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** body'ye taşınır ki açık panellerin de üstünde görünsün; dokunuşları engellemez. */
export function Overlay({ children }: { children: ReactNode }) {
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 100001, display: 'flex', overflow: 'hidden' }}>{children}</div>,
    document.body,
  );
}
