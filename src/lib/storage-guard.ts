// Hesapsız kullanıcının verisi yalnızca tarayıcıda durur. Safari, ana ekrana eklenmemiş ve bir süre (7 gün) açılmayan
// sitenin verisini silebilir. Açılışta tarayıcıdan verinin kalıcı tutulması istenir; tutulmuyorsa ana ekranda nazik,
// kapatılabilir bir uyarı görünür (src/components/save-notice.tsx).

import { Platform } from 'react-native';
import { create } from 'zustand';

interface Safety {
  /** null: henüz bakılmadı · iOS/Android uygulamasında her zaman true */
  persisted: boolean | null;
  /** Ana ekrana eklenmiş uygulama olarak mı açıldı? (Safari bunu silmez) */
  standalone: boolean;
  /** Uyarının en son kapatıldığı an (ms) */
  dismissedAt: number;
}

const DISMISS_KEY = 'zinciri-kirma/save-notice';
/** Kapatılan uyarı, durum değişmediyse bu kadar sonra yeniden görünür. */
export const NOTICE_AGAIN_MS = 14 * 86_400_000;

export const useStorageSafety = create<Safety>(() => ({ persisted: null, standalone: false, dismissedAt: 0 }));

/** Açılışta bir kez. Firefox kalıcı depolama için soru penceresi açtığından orada yalnızca durum okunur. */
export async function checkStorage(): Promise<void> {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined' || typeof window === 'undefined') {
    useStorageSafety.setState({ persisted: true });
    return;
  }
  const standalone = !!window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  let dismissedAt = 0;
  try {
    dismissedAt = Number(localStorage.getItem(DISMISS_KEY)) || 0;
  } catch {
    /* gizli sekme */
  }
  let persisted = false;
  try {
    const s = navigator.storage;
    persisted = (await s?.persisted?.()) ?? false;
    if (!persisted && s?.persist && !/firefox/i.test(navigator.userAgent)) persisted = await s.persist();
  } catch {
    /* desteklenmiyor */
  }
  useStorageSafety.setState({ persisted, standalone, dismissedAt });
}

export function dismissSaveNotice() {
  const now = Date.now();
  try {
    localStorage.setItem(DISMISS_KEY, String(now));
  } catch {
    /* gizli sekme */
  }
  useStorageSafety.setState({ dismissedAt: now });
}

/** Uyarı gerekli mi? Kalıcı ya da ana ekrandaysa, yakın zamanda kapatıldıysa gerekmez. */
export const needsSaveNotice = (s: Safety, now: number) => s.persisted === false && !s.standalone && now - s.dismissedAt > NOTICE_AGAIN_MS;
