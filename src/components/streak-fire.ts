// Seri alevi kademeleri: seri büyüdükçe alev güçlenir. Cam ve Piksel sahneleri kullanır.

interface Level {
  /** Alev yüksekliği (tabana göre) */
  height: number;
  tongues: number;
  sparks: number;
  /** dış, orta, iç */
  colors: [string, string, string];
  glow: string;
}

/** Seri gününe göre kademe. 0: alev yok. */
export function fireLevel(streak: number): number {
  if (streak <= 0) return 0;
  if (streak < 3) return 1;
  if (streak < 7) return 2;
  if (streak < 14) return 3;
  if (streak < 30) return 4;
  return 5;
}

export const FIRE_LEVELS: Level[] = [
  { height: 0, tongues: 0, sparks: 0, colors: ['', '', ''], glow: '' },
  { height: 0.5, tongues: 3, sparks: 3, colors: ['#E8501C', '#FF8A2B', '#FFD27A'], glow: '#FF7A1A' },
  { height: 0.62, tongues: 4, sparks: 5, colors: ['#E8451A', '#FF8420', '#FFDE8A'], glow: '#FF7A1A' },
  { height: 0.76, tongues: 5, sparks: 7, colors: ['#E33A12', '#FF7D14', '#FFE79E'], glow: '#FF6A10' },
  { height: 0.9, tongues: 5, sparks: 9, colors: ['#D92B12', '#FF7410', '#FFF0B8'], glow: '#FF5A0A' },
  // 30+ gün: içi maviye dönen en sıcak alev
  { height: 1, tongues: 6, sparks: 11, colors: ['#C81E4A', '#FF6A1A', '#BDEBFF'], glow: '#FF4D2E' },
];
