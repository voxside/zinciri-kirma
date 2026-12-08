// Kısa onay bildirimi ("Yarına aktarıldı" gibi). Ekranın altında 2,2 sn görünür, kendiliğinden kaybolur.

import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { S, type Theme } from '@/constants/theme';
import { useStyles } from '@/theme/theme-context';

const useToastStore = create<{ text: string | null; seq: number }>(() => ({ text: null, seq: 0 }));

export function showToast(text: string) {
  useToastStore.setState((s) => ({ text, seq: s.seq + 1 }));
}

export function Toast() {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const text = useToastStore((s) => s.text);
  const seq = useToastStore((s) => s.seq);
  useEffect(() => {
    if (!text) return;
    const id = setTimeout(() => useToastStore.setState({ text: null }), 2200);
    return () => clearTimeout(id);
  }, [text, seq]);
  if (!text) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { bottom: insets.bottom + 96 }]}>
      <Animated.View key={seq} entering={FadeInDown.duration(180)} exiting={FadeOutDown.duration(160)} style={styles.box} accessibilityRole="alert" aria-live="polite">
        <Text style={styles.text}>{text}</Text>
      </Animated.View>
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 50 },
    box: {
      backgroundColor: t.text,
      borderRadius: t.r.lg,
      paddingHorizontal: S.lg,
      paddingVertical: 11,
      maxWidth: 360,
      boxShadow: '0 6px 18px rgba(0,0,0,0.25)',
    },
    text: { color: t.bg, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  });
