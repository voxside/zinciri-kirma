import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountCard } from '@/components/account-card';
import { NotesSection } from '@/components/notes-section';
import { PersonalizeCard } from '@/components/personalize-card';
import { MaxContentWidth, R, S, type Theme } from '@/constants/theme';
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
    </ScrollView>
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
        <Text style={styles.title}>⏱ Zaman Test Paneli</Text>
        <Text style={styles.text}>
          Saati ileri/geri alarak gündüz–akşam temasını ve gün dönümünü beklemeden test et.
        </Text>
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
    screen: { flex: 1, backgroundColor: t.bg },
    content: { paddingHorizontal: S.lg, paddingBottom: S.xxl, gap: S.lg, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
    heading: { color: t.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.md,
      padding: S.lg,
      borderRadius: R.lg,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.border,
    },
    title: { color: t.text, fontSize: 15, fontWeight: '800' },
    text: { color: t.textDim, fontSize: 12.5, lineHeight: 17, marginTop: 3 },
  });
