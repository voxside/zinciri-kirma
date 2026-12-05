// Çıkış: önce bekleyen değişiklikler buluta gönderilir, sonra cihazdaki hesap verisi silinir. Böylece aynı cihazda
// başka hesapla giriş yapan kişi önceki hesabın görevlerini görmez ve görevler yeni hesaba taşınıp çoğalmaz.

import { Alert, Platform } from 'react-native';

import { NO_GREETED } from '@/shared/aquarium';
import { useGreetings } from '@/lib/greetings';
import { signOut } from '@/lib/supabase';
import { syncNow, useSyncStatus } from '@/lib/sync';
import { useAppStore } from '@/store/app-store';
import { useSettings } from '@/store/settings-store';

const UNSAVED = 'Bazı değişiklikler buluta gönderilemedi (bağlantı yok olabilir). Çıkarsan bu cihazdaki kaydedilmemiş değişiklikler silinir. Yine de çıkılsın mı?';

function confirmUnsaved(): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(typeof window !== 'undefined' && window.confirm(UNSAVED));
  return new Promise((resolve) =>
    Alert.alert('Kaydedilmemiş değişiklik', UNSAVED, [
      { text: 'Vazgeç', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Çık', style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}

/** Cihazdaki hesap verisini boşaltır (bulut olduğu gibi kalır). */
export function wipeDevice() {
  useAppStore.getState().resetForAccount(null);
  useSettings.setState({ ownerId: null, entries: {} });
  useGreetings.setState({ seen: NO_GREETED });
}

/** false: kullanıcı vazgeçti. */
export async function signOutAndWipe(): Promise<boolean> {
  await syncNow();
  if (useSyncStatus.getState().status === 'error' && !(await confirmUnsaved())) return false;
  await signOut();
  wipeDevice();
  return true;
}
