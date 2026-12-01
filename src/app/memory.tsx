import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountCard } from '@/components/account-card';
import { Switch } from '@/components/switch';
import { NotesSection } from '@/components/notes-section';
import { PersonalizeCard } from '@/components/personalize-card';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { runningBuild } from '@/lib/update';
import { useWorldState } from '@/pixel/world/world-ready';
import { usePrefs } from '@/store/settings-store';
import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { useTimeStore } from '@/lib/app-time';
import { useStyles, useTheme } from '@/theme/theme-context';

export default function MemoryScreen() {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + S.md }]}>
      <Text style={styles.heading}>Hafıza</Text>
      <NotesSection />
      <PersonalizeCard />
      <AccountCard />
      <DevCard />
      <BuildLine />
    </ScrollView>
  );
}

/** Hangi sürüm çalışıyor, arka plan çiziliyor mu? Telefonda sorun ararken tek bakışta görülsün. */
function BuildLine() {
  const styles = useStyles(makeStyles);
  const { state } = useWorldState();
  const reduced = useReducedMotion();
  const { scenery, look } = usePrefs();
  const build = runningBuild();
  if (!build) return null;
  const scene = !scenery || look === 'classic' ? 'kapalı' : state === 'failed' ? 'çizilemedi' : reduced ? 'durağan (Hareketi Azalt açık)' : 'canlı';
  return (
    <Text style={styles.text} selectable>
      Sürüm {build.slice(0, 8)} · Arka plan {scene}
    </Text>
  );
}

/** Geliştirici ayarları: Zaman Test Paneli düğmesini göster/gizle. */
function DevCard() {
  const t = useTheme();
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
        trackColor={{ true: t.primary, false: t.surface2 }}
        thumbColor="#fff"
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
