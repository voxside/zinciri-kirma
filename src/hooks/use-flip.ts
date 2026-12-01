// Halkanın ön/arka çevrilişi. Yalnızca 2B: perspektif, backface ve üst üste duran 3B katman yok
// (bunlar bazı ekran kartlarında titriyordu). Dinlenirken tek yüz çizilir, dönüşüm uygulanmaz.

import { useEffect, useRef, useState } from 'react';
import { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useReducedMotion } from '@/hooks/use-reduced-motion';
import type { TaskFace } from '@/types/models';

const HALF_MS = 190;

/** `shown`: şu an çizilmesi gereken yüz · `style`: yüzü saran kutunun stili */
export function useFlip(face: TaskFace) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(face);
  const k = useSharedValue(1);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (face === shown) return;
    if (reduced) {
      const id = setTimeout(() => setShown(face), 0);
      return () => clearTimeout(id);
    }
    k.set(
      withTiming(0, { duration: HALF_MS, easing: Easing.in(Easing.quad) }, (done) => {
        if (done) runOnJS(setShown)(face);
      }),
    );
  }, [face, shown, reduced, k]);

  // Yeni yüz yerine oturunca açılır.
  useEffect(() => {
    if (shown === face && !first.current) k.set(withTiming(1, { duration: HALF_MS + 40, easing: Easing.out(Easing.quad) }));
  }, [shown, face, k]);

  const style = useAnimatedStyle(() => {
    const v = k.get();
    return { opacity: 0.25 + 0.75 * v, transform: [{ scaleX: Math.max(0.02, v) }] };
  });
  return { shown, style };
}
