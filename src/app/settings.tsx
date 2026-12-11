// Ayarlar: ana ekrandaki dişli simgesinden açılır (alt menüde sekmesi yok).
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { AccountCard } from '@/components/account-card';
import { ChevronIcon } from '@/components/icons';
import { Switch } from '@/components/switch';
import { PersonalizeCard } from '@/components/personalize-card';
import { ReminderCard } from '@/components/reminder-card';
import { WelcomeReplay } from '@/components/intro-slides';
import { BackLink } from '@/components/ui';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useScenery } from '@/hooks/use-scenery';
import { haptic } from '@/lib/haptics';
import { runningBuild } from '@/lib/update';
import { usePrefs } from '@/store/settings-store';
import { replayWelcome } from '@/store/welcome-store';
import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { useTimeStore } from '@/lib/app-time';
import { useStyles } from '@/theme/theme-context';

/** Sürüm satırına bu kadar hızlı dokunuş geliştirici araçlarını açar/kapatır. */
const DEV_TAPS = 7;
const DEV_WINDOW_MS = 4000;

export default function SettingsScreen() {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  // Test paneli açık kalmışsa düğmesi de görünür (kapatabilsin diye).
  const dev = useTimeStore((s) => s.devMode || s.panelEnabled);
  return (
    <ScrollView
      style={styles.screen}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + S.md }]}>
      <BackLink label="Bugün" onPress={() => router.navigate('/')} />
      <Text style={styles.heading}>Ayarlar</Text>
      <PersonalizeCard />
      <Pressable
        onPress={() => {
          haptic.tap();
          router.navigate('/friends');
        }}
        accessibilityRole="button"
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Arkadaşlar ve bildirimler</Text>
          <Text style={styles.text}>Arkadaş kodun, dürtmeler, haftalık sıralama</Text>
        </View>
        <ChevronIcon />
      </Pressable>
      <ReminderCard />
      <Pressable
        onPress={() => {
          haptic.tap();
          router.navigate('/shortcuts');
        }}
        accessibilityRole="button"
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Kestirmeler ve Claude</Text>
          <Text style={styles.text}>Siri ile sabah planı, sesle görev, anahtarlar</Text>
        </View>
        <ChevronIcon />
      </Pressable>
      <Pressable
        onPress={() => {
          haptic.tap();
          replayWelcome();
        }}
        accessibilityRole="button"
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Tanıtımı Tekrar Gör</Text>
          <Text style={styles.text}>Zincir, petler, Claude ve Siri 4 kısa ekranda</Text>
        </View>
        <ChevronIcon />
      </Pressable>
      <AccountCard />
      {dev ? <DevCard /> : null}
      <BuildLine />
      <WelcomeReplay />
    </ScrollView>
  );
}

/**
 * Sade sürüm satırı. 7 hızlı dokunuş geliştirici araçlarını açar/kapatır; açıkken arka planın çizim durumu da yazılır
 * (telefonda sorun ararken tek bakışta görülsün).
 */
function BuildLine() {
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  const { scenery } = usePrefs();
  const live = useScenery();
  const dev = useTimeStore((s) => s.devMode);
  const taps = useRef<number[]>([]);
  const [note, setNote] = useState('');
  const build = runningBuild();
  if (!build) return null;
  const scene = !scenery ? 'kapalı' : !live ? 'kapalı (cihaz yavaş)' : reduced ? 'durağan (Hareketi Azalt açık)' : 'canlı';
  const tap = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((x) => now - x < DEV_WINDOW_MS), now];
    if (taps.current.length < DEV_TAPS) return;
    taps.current = [];
    const on = !useTimeStore.getState().devMode;
    // Kapatırken test paneli düğmesi de gizlenir.
    useTimeStore.setState(on ? { devMode: true } : { devMode: false, panelEnabled: false });
    haptic.complete();
    setNote(on ? 'Geliştirici araçları açıldı' : 'Geliştirici araçları kapandı');
  };
  return (
    <Pressable onPress={tap} accessibilityRole="text" accessibilityLabel={`Sürüm ${build.slice(0, 8)}`}>
      <Text style={styles.text}>
        Sürüm {build.slice(0, 8)}
        {dev ? ` · Arka plan ${scene}` : ''}
        {note ? ` · ${note}` : ''}
      </Text>
    </Pressable>
  );
}

/** Geliştirici ayarları (yalnızca geliştirici araçları açıkken): Zaman Test Paneli düğmesini göster/gizle. */
function DevCard() {
  const styles = useStyles(makeStyles);
  const enabled = useTimeStore((s) => s.panelEnabled);
  return (
    <View style={styles.card}>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>Zaman Test Paneli</Text>
      </View>
      <Switch
        value={enabled}
        onValueChange={(v) => {
          useTimeStore.setState({ panelEnabled: v });
        }}
        accessibilityLabel="Zaman test panelini göster"
      />
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.screen },
    content: { paddingHorizontal: S.lg, paddingBottom: S.xxl, gap: S.lg, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
    heading: { color: t.text, ...t.type.display },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.md,
      padding: S.lg,
      borderRadius: t.r.lg,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      ...t.panel(),
    },
    title: { color: t.text, fontSize: 15, fontWeight: '800' },
    text: { color: t.textDim, fontSize: 13, lineHeight: 17, marginTop: 3 },
  });
