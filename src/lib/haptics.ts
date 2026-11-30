import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const native = Platform.OS === 'ios' || Platform.OS === 'android';

/** Web: Android tarayıcıları titreşimi destekler; iPhone Safari desteklemez (sessizce geçilir). */
function vibrate(pattern: number | number[]) {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern);
}

export const haptic = {
  tap: () => {
    if (native) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  },
  complete: () => {
    if (native) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    else vibrate(18);
  },
  success: () => {
    if (native) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    else vibrate([24, 50, 40]);
  },
};
