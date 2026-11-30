import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// Reanimated'ın kendi kancası yalnızca açılışta okur; kullanıcı ayarı değiştirince de tepki verelim.
const QUERY = '(prefers-reduced-motion: reduce)';
const media = Platform.OS === 'web' && typeof window !== 'undefined' ? window.matchMedia?.(QUERY) : undefined;

let nativeValue = false;
const listeners = new Set<() => void>();
if (Platform.OS !== 'web') {
  const set = (v: boolean) => {
    nativeValue = v;
    listeners.forEach((l) => l());
  };
  AccessibilityInfo.isReduceMotionEnabled().then(set).catch(() => {});
  AccessibilityInfo.addEventListener('reduceMotionChanged', set);
}

function subscribe(cb: () => void) {
  if (media) {
    media.addEventListener('change', cb);
    return () => media.removeEventListener('change', cb);
  }
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Kullanıcı "hareketi azalt" istemiş mi? */
export const useReducedMotion = () =>
  useSyncExternalStore(
    subscribe,
    () => media?.matches ?? nativeValue,
    () => false,
  );
