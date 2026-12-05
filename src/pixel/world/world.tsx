// Uygulamanın arka planı: saate bağlı piksel dünya. Ana ekranda canlıdır; öteki sekmelerde hareketsizdir.
// Piksel görünümde öteki sekmelerde zemin rengiyle örtülür; cam görünümde çekilir ve altındaki atmosfer görünür.

import { usePathname } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { VEIL } from '@/constants/skin';
import { useToday } from '@/hooks/use-day';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useAppNow } from '@/lib/app-time';
import { probeFrames } from '@/lib/perf-guard';
import { chainAtRisk } from '@/shared/game';
import { moonPhase, skyMinute } from '@/shared/sky';
import { useTheme } from '@/theme/theme-context';
import { WorldCanvas } from './world-canvas';
import { useWorldState } from './world-ready';

// Geçiş yalnızca opaklıkla; kaybolunca görünmez olur ki ekran kartı boşuna çizmesin.
const FADE = Platform.OS === 'web' ? ({ transitionProperty: 'opacity, visibility', transitionDuration: '420ms' } as object) : {};
const FRONT = { opacity: 1, visibility: 'visible', ...FADE } as object;
const BACK = { opacity: 0, visibility: 'hidden', ...FADE } as object;

export function World() {
  const t = useTheme();
  const now = useAppNow();
  const home = usePathname() === '/';
  const still = useReducedMotion();
  const glass = t.look === 'glass';
  const { progress } = useToday();
  const date = new Date(now);
  const hasTasks = progress.targetPoints > 0;
  const full = progress.status === 'full' || progress.status === 'saved';
  const phase = Math.round(moonPhase(date) * 60) / 60;
  const colors = useMemo(() => [t.accent, '#FFFFFF', t.primary, '#FF8FB1', '#FFD36B'], [t.accent, t.primary]);
  // Zayıf cihaz: canlı sahne ana ekranda akıcı değilse bu cihazda kendiliğinden kapanır.
  const drawn = useWorldState((s) => s.state === 'ok');
  useEffect(() => (home && !still && drawn ? probeFrames() : undefined), [home, still, drawn]);

  return (
    <View style={[StyleSheet.absoluteFill, glass && (home ? FRONT : BACK)]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <WorldCanvas
        minute={skyMinute(date.getHours() * 60 + date.getMinutes(), t.mode)}
        glass={glass}
        phase={phase}
        progress={hasTasks ? progress.displayProgress : 0}
        full={full}
        risk={!full && chainAtRisk(progress.displayProgress, hasTasks, date.getHours())}
        live={home}
        still={still}
        colors={colors}
      />
      {home || glass ? null : <View style={[StyleSheet.absoluteFill, { backgroundColor: t.bg, opacity: VEIL[t.mode] }]} />}
    </View>
  );
}
