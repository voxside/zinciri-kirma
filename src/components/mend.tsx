// iOS/Android: tuval yok, onarım anında biter. Asıl efekt web'dedir: mend.web.tsx

import { useEffect } from 'react';

export function Mend({ onEnd }: { size: number; left: number; top: number; seed: string; onEnd: () => void; pixel?: boolean }) {
  useEffect(() => {
    const id = setTimeout(onEnd, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
