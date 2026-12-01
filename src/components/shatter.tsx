// iOS/Android: parçacık tuvali yok, doğrudan davet gösterilir. Asıl efekt web'dedir: shatter.web.tsx

import { useEffect } from 'react';

import type { MarketItem, Slot } from '@/shared/market';

export function Shatter({ onEnd }: { worn: Partial<Record<Slot, MarketItem>>; onEnd: () => void }) {
  useEffect(() => {
    const id = setTimeout(onEnd, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
