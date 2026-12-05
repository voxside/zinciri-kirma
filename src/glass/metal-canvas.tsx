// iOS/Android: WebGL tuvali yok; ana ekran Piksel sahnesine döner. Asıl çizim: metal-canvas.web.tsx

import type { ChainFrame } from './chain-gl';

export const chainSupported = () => false;

export function MetalCanvas(_props: { frame: ChainFrame; still: boolean }) {
  return null;
}
