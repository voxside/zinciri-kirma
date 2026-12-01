import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Celebration } from '@/components/celebration';
import { GameFx } from '@/pixel/game-fx';
import { Atmosphere } from '@/glass/atmosphere';
import { World } from '@/pixel/world/world';
import { AppTabs } from '@/components/tab-bar';
import { TimePanel } from '@/components/time-panel';
import { useDayRollover, useHydrated } from '@/hooks/use-day';
import { useSummaryEngine } from '@/hooks/use-summary';
import { useSyncEngine } from '@/hooks/use-sync';
import { useWebPwa } from '@/hooks/use-web-pwa';
import { useBriefEngine } from '@/lib/brief';
import { useAutoUpdate } from '@/lib/update';
import { useAppStore } from '@/store/app-store';
import { usePrefs } from '@/store/settings-store';
import { AppThemeProvider, useTheme } from '@/theme/theme-context';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const hydrated = useHydrated();
  useDayRollover(hydrated);
  useSyncEngine(hydrated);
  useSummaryEngine(hydrated);
  useBriefEngine(hydrated, useAppStore((s) => s.today));

  useEffect(() => {
    if (hydrated) SplashScreen.hideAsync().catch(() => {});
  }, [hydrated]);

  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <ThemedRoot hydrated={hydrated} />
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}

function ThemedRoot({ hydrated }: { hydrated: boolean }) {
  const t = useTheme();
  const { scenery } = usePrefs();
  useWebPwa(t);
  useAutoUpdate();
  const navTheme = useMemo(() => {
    const base = t.mode === 'day' ? DefaultTheme : DarkTheme;
    return {
      ...base,
      colors: { ...base.colors, background: t.screen, card: t.surface, primary: t.primary, border: t.border, text: t.text },
    };
  }, [t]);

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={t.statusBar} />
      {hydrated ? (
        <View style={{ flex: 1, backgroundColor: t.bg }}>
          {t.look === 'glass' ? <Atmosphere /> : null}
          {t.scenery || (t.look === 'glass' && scenery && Platform.OS === 'web') ? <World /> : null}
          <AppTabs />
          <TimePanel />
          <Celebration />
          <GameFx />
        </View>
      ) : (
        <View style={{ flex: 1, backgroundColor: t.bg }} />
      )}
    </ThemeProvider>
  );
}
