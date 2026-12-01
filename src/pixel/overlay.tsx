import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/** Her şeyin üstünde, dokunuşu engellemeyen katman (iOS/Android). Web: overlay.web.tsx */
export function Overlay({ children }: { children: ReactNode }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {children}
    </View>
  );
}
