// Ana sahne piksel mi çiziliyor? Cam seçili olsa da cihaz 3B halkayı çizemiyorsa sahne piksele düşer.
// Kırılma ve onarım efektleri de buna göre cam ya da piksel çizilir.

import { chainSupported } from '@/glass/metal-canvas';
import { usePrefs } from '@/store/settings-store';

export function usePixelScene(): boolean {
  const { look } = usePrefs();
  return look !== 'glass' || !chainSupported();
}
