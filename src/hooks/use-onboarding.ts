// İlk kurulumun hangi adımlarının gösterileceği. Hesapta veri olup olmadığı ilk eşitlemeden sonra kesinleşir; o ana dek
// (en çok 8 sn) karar verilmez: eski kullanıcı bir an kurulum ekranı görmesin.

import { useEffect, useState } from 'react';

import { isSupabaseConfigured } from '@/lib/supabase';
import { useSyncStatus } from '@/lib/sync';
import { isPendingExample } from '@/shared/day-plan';
import { onboardSteps, type OnboardStep } from '@/shared/onboarding';
import { useAppStore } from '@/store/app-store';
import { setPrefs, usePrefs } from '@/store/settings-store';

const WAIT_MS = 8000;

/** null: henüz bilinmiyor (bekle) · []: uygulamaya geç */
export function useOnboarding(): OnboardStep[] | null {
  const { setupDone, name } = usePrefs();
  const hasData = useAppStore(
    (s) => s.tasks.some((x) => !isPendingExample(x)) || s.rules.length > 0 || Object.keys(s.chainDays).length > 0 || s.interests.length > 0,
  );
  const { status, lastSyncedAt } = useSyncStatus();
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setWaited(true), WAIT_MS);
    return () => clearTimeout(id);
  }, []);
  const known = !isSupabaseConfigured || !!lastSyncedAt || status === 'error' || status === 'paused' || status === 'off' || waited;

  // Verisi olan hesap kurulumu bir daha görmesin (sonradan bütün görevlerini silse bile).
  useEffect(() => {
    if (known && hasData && !setupDone) setPrefs({ setupDone: true });
  }, [known, hasData, setupDone]);

  return known ? onboardSteps({ setupDone, hasData, name }) : null;
}
