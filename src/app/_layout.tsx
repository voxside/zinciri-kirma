import { DarkTheme, DefaultTheme, type Href, router, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AccountGate } from '@/components/account-gate';
import { AuthScreen } from '@/components/auth-screen';
import { Onboarding } from '@/components/onboarding';
import { Celebration } from '@/components/celebration';
import { GameFx } from '@/pixel/game-fx';
import { Atmosphere } from '@/glass/atmosphere';
import { World } from '@/pixel/world/world';
import { AppTabs } from '@/components/tab-bar';
import { QuickView } from '@/components/quick-view';
import { TimePanel } from '@/components/time-panel';
import { useDayRollover, useHydrated } from '@/hooks/use-day';
import { useSyncEngine } from '@/hooks/use-sync';
import { useWebPwa } from '@/hooks/use-web-pwa';
import { useOnboarding } from '@/hooks/use-onboarding';
import { useAccountGate } from '@/lib/account-gate';
import { useBriefEngine } from '@/lib/brief';
import { isSupabaseConfigured } from '@/lib/supabase';
import { exitCreative } from '@/lib/creative';
import { checkStorage } from '@/lib/storage-guard';
import { type Launch, parseLaunch } from '@/shared/launch';
import { useAutoUpdate } from '@/lib/update';
import { useAppStore } from '@/store/app-store';
import { useScenery } from '@/hooks/use-scenery';
import { AppThemeProvider, NightThemeProvider, useTheme } from '@/theme/theme-context';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const hydrated = useHydrated();
  // Yarım kalmış Yaratıcı Mod (sayfa yenilendi/kapandı): eşitleme başlamadan gerçek veri geri yüklenir.
  useEffect(() => {
    if (!hydrated) return;
    exitCreative();
    // Tarayıcıdan verinin kalıcı tutulmasını iste (hesapsız kullanıcı için önemli; olmazsa ana ekranda uyarı çıkar).
    void checkStorage();
  }, [hydrated]);
  useDayRollover(hydrated);
  useSyncEngine(hydrated);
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

/**
 * Zorunlu hesap ve ilk kurulum: oturum yoksa karşılama/giriş ekranı, yeni hesapta ilk kurulum, sonra uygulama.
 * Bulut bağlı değilse (yerel geliştirme) kapı yok.
 */
function Gate({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  const session = useAccountGate((s) => s.session);
  const member = !isSupabaseConfigured || session === 'member';
  const steps = useOnboarding();
  if (isSupabaseConfigured && session === 'unknown') return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  if (!member)
    return (
      <NightThemeProvider>
        <AuthScreen />
      </NightThemeProvider>
    );
  if (steps === null) return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  if (steps.length)
    return (
      <NightThemeProvider>
        <Onboarding steps={steps} />
      </NightThemeProvider>
    );
  return <>{children}</>;
}

const readLaunch = (): Launch => (Platform.OS === 'web' && typeof window !== 'undefined' ? parseLaunch(window.location.search, window.location.hash) : { quick: false, path: null });

function ThemedRoot({ hydrated }: { hydrated: boolean }) {
  const t = useTheme();
  const scenery = useScenery();
  const [launch, setLaunch] = useState(readLaunch);
  // Uygulama zaten açıkken kestirme yalnızca # kısmını değiştirebilir.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const again = () => {
      const next = readLaunch();
      if (next.quick || next.path) setLaunch(next);
    };
    window.addEventListener('hashchange', again);
    return () => window.removeEventListener('hashchange', again);
  }, []);
  useEffect(() => {
    if (hydrated && launch.path) router.replace(launch.path as Href);
  }, [hydrated, launch.path]);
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
      {hydrated && launch.quick ? (
        <QuickView
          onFull={() => {
            window.history.replaceState(null, '', '/');
            setLaunch({ quick: false, path: null });
          }}
        />
      ) : hydrated ? (
        <Gate>
        <View style={{ flex: 1, backgroundColor: t.bg }}>
          {t.look === 'glass' ? <Atmosphere /> : null}
          {t.scenery || (t.look === 'glass' && scenery && Platform.OS === 'web') ? <World /> : null}
          <AppTabs />
          <TimePanel />
          <Celebration />
          <GameFx />
        </View>
        </Gate>
      ) : (
        <View style={{ flex: 1, backgroundColor: t.bg }} />
      )}
      {hydrated ? <AccountGate /> : null}
    </ThemeProvider>
  );
}
