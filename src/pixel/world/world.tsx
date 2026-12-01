// Uygulamanın arka planı: saate bağlı piksel dünya. Ana ekranda canlıdır; öteki sekmelerde hareketsizdir ve
// okunabilirlik için zemin rengiyle örtülür.

import { usePathname } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { VEIL } from '@/constants/skin';
import { useToday } from '@/hooks/use-day';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useAppNow } from '@/lib/app-time';
import { chainAtRisk } from '@/shared/game';
import { moonPhase, skyMinute } from '@/shared/sky';
import { useTheme } from '@/theme/theme-context';
import { WorldCanvas } from './world-canvas';

export function World() {
  const t = useTheme();
  const now = useAppNow();
  const home = usePathname() === '/';
  const still = useReducedMotion();
  const { progress } = useToday();
  const date = new Date(now);
  const hasTasks = progress.targetPoints > 0;
  const full = progress.status === 'full' || progress.status === 'saved';
  const phase = Math.round(moonPhase(date) * 60) / 60;
  const colors = useMemo(() => [t.accent, '#FFFFFF', t.primary, '#FF8FB1', '#FFD36B'], [t.accent, t.primary]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <WorldCanvas
        minute={skyMinute(date.getHours() * 60 + date.getMinutes(), t.mode)}
        phase={phase}
        progress={hasTasks ? progress.displayProgress : 0}
        full={full}
        risk={!full && chainAtRisk(progress.displayProgress, hasTasks, date.getHours())}
        live={home}
        still={still}
        colors={colors}
      />
      {home ? null : <View style={[StyleSheet.absoluteFill, { backgroundColor: t.bg, opacity: VEIL[t.mode] }]} />}
    </View>
  );
}
