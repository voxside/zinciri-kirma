// Uygulama şu an ekranda mı? Web'de sekme görünürlüğü, telefonda uygulamanın önde olması (AppState 'active').
// Arka planda açık kalan sekmede selam "görüldü" sayılmasın diye kullanılır.

import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

const subscribe = (cb: () => void) => {
  const sub = AppState.addEventListener('change', cb);
  return () => sub.remove();
};
const snapshot = () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive';

export function usePageVisible(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => true);
}
