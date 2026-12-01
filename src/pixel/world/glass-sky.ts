// Cam görünümün piksel gökyüzü. Renkler atmosferin okunabilirliği denetlenmiş tonlarından gelir; yere vuran ışık
// gündüz yeterince aydınlık, gece yeterince koyu tutulur: saydam kartların yazısı her saatte okunur.
// Testler: tests/glass-world.test.mjs

import type { Tone } from '../../shared/atmosphere';
import type { RGB, Sky } from '../../shared/sky';

const rgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const WHITE: RGB = [255, 255, 255];
const NIGHT_LIGHT = 0.27;

export function glassSky(sky: Sky, { mode, tone }: { mode: 'day' | 'night'; tone: Tone }): Sky {
  const [top, mid, low] = tone.map(rgb);
  if (mode === 'day') {
    return {
      ...sky,
      top,
      mid,
      low,
      stars: 0,
      moon: null,
      light: mix(sky.light, [1, 1, 1], 0.7),
      cloud: mix(sky.cloud, WHITE, 0.6),
      cloudShade: mix(mid, WHITE, 0.25),
    };
  }
  const k = Math.min(1, NIGHT_LIGHT / Math.max(...sky.light));
  return {
    ...sky,
    top,
    mid,
    low,
    sun: null,
    stars: Math.max(0.15, sky.stars),
    light: [sky.light[0] * k, sky.light[1] * k, sky.light[2] * k],
    cloud: mix(mid, sky.cloud, 0.2),
    cloudShade: mix(mid, sky.cloudShade, 0.14),
  };
}
