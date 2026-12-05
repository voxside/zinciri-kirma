// iOS/Android: parçacık tuvali yok, doğrudan davet gösterilir. Asıl efekt web'dedir: shatter.web.tsx

import { useEffect } from 'react';

export function Shatter({ onEnd }: { seed: string; onEnd: () => void; pixel?: boolean }) {
  useEffect(() => {
    const id = setTimeout(onEnd, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
