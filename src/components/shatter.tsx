// iOS/Android: parçacık tuvali yok; cansız figür yığını yerine baloncuk doğrudan zemin çizgisinin üstünde çıkar ve
// davet gösterilir. Asıl efekt web'dedir: shatter.web.tsx

import { useEffect } from 'react';

export function Shatter({
  onEnd,
  floor,
  onLanded,
}: {
  seed: string;
  onEnd: () => void;
  pixel?: boolean;
  /** Figürlerin düşüp yatacağı çizgi (ekran y) */
  floor: number;
  still?: boolean;
  onLanded?: (top: number) => void;
}) {
  useEffect(() => {
    const id = setTimeout(() => {
      onLanded?.(floor - 40);
      onEnd();
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
