// Hesapsız ve kalıcı depolaması olmayan kullanıcıya tek satırlık, kapatılabilir uyarı. Yalnızca kaybedecek bir şey
// olduğunda (kendi görevi, kapanmış günü ya da ilgi alanı) görünür; 14 gün içinde yeniden çıkmaz.

import { Pressable, StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { openAccount } from '@/lib/account-gate';
import { useTimeStore } from '@/lib/app-time';
import { haptic } from '@/lib/haptics';
import { dismissSaveNotice, needsSaveNotice, useStorageSafety } from '@/lib/storage-guard';
import { useSyncStatus } from '@/lib/sync';
import { EXAMPLE_REF } from '@/shared/day-plan';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import { CloseIcon } from './icons';

export function SaveNotice() {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const status = useSyncStatus((s) => s.status);
  const safety = useStorageSafety();
  const hasData = useAppStore((s) => s.tasks.some((x) => x.sourceRef !== EXAMPLE_REF) || Object.keys(s.chainDays).length > 0 || s.interests.length > 0);
  // Gerçek saat (30 sn'de bir tikler; simülasyon kaydırması eklenmez)
  const now = useTimeStore((s) => s.tick);
  const guest = status === 'signed_out' || status === 'off';
  if (!guest || !hasData || !needsSaveNotice(safety, now)) return null;
  const canSignUp = status === 'signed_out';
  return (
    <View style={styles.box} accessibilityRole="summary">
      <Pressable
        style={styles.body}
        disabled={!canSignUp}
        accessibilityRole={canSignUp ? 'button' : 'text'}
        accessibilityLabel={canSignUp ? 'Verilerin yalnızca bu cihazda. Korumak için hesap aç' : undefined}
        onPress={() => {
          haptic.tap();
          openAccount('signup');
        }}>
        <Text style={styles.title}>Verilerin yalnızca bu cihazda</Text>
        <Text style={styles.text}>
          {canSignUp ? 'Tarayıcı bir süre açılmayan sitenin verisini silebilir. Hesap aç ya da ana ekrana ekle.' : 'Tarayıcı bir süre açılmayan sitenin verisini silebilir. Ana ekrana ekle.'}
          {canSignUp ? <Text style={styles.link}> Hesap aç</Text> : null}
        </Text>
      </Pressable>
      <Pressable
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Uyarıyı kapat"
        onPress={() => {
          haptic.tap();
          dismissSaveNotice();
        }}
        style={styles.close}>
        <CloseIcon size={16} color={t.textDim} />
      </Pressable>
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    box: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.sm,
      marginHorizontal: S.lg,
      marginTop: S.sm,
      paddingLeft: S.md,
      paddingRight: S.sm,
      paddingVertical: 8,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      backgroundColor: t.surface,
      ...t.panel(),
    },
    body: { flex: 1 },
    title: { color: t.text, fontSize: 14, fontWeight: '800' },
    text: { color: t.textDim, fontSize: 13, lineHeight: 18, marginTop: 1 },
    link: { color: t.accentText, fontWeight: '800' },
    close: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  });
