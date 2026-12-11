// Ana ekranda okunmamış dürtme: "Emre seni dürttü: Zinciri kırma!" · Teşekkürler (okundu yapar ve kapanır).
// Aynı anda tek şerit; sıradaki varsa kapanınca o görünür.

import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { NUDGE_TEXT } from '@/shared/friends';
import { useFriendsStore } from '@/store/friends-store';
import { useStyles } from '@/theme/theme-context';

export function NudgeBanner() {
  const styles = useStyles(makeStyles);
  const nudge = useFriendsStore((s) => s.unreadNudges[0]);
  const more = useFriendsStore((s) => s.unreadNudges.length - 1);
  if (!nudge) return null;
  return (
    <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Text style={styles.wave}>👋</Text>
      <Text style={styles.text}>
        <Text style={styles.name}>{nudge.senderName}</Text> seni dürttü: {NUDGE_TEXT[nudge.messageKey]}
        {more > 0 ? <Text style={styles.more}> (+{more})</Text> : null}
      </Text>
      <Pressable
        onPress={() => {
          haptic.tap();
          void useFriendsStore.getState().markNudgeAsRead(nudge.id);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Teşekkürler, ${nudge.senderName} dürtmesini kapat`}
        style={({ pressed }) => [styles.btn, pressed && { opacity: 0.7 }]}>
        <Text style={styles.btnText}>Teşekkürler</Text>
      </Pressable>
    </View>
  );
}

/** Ana ekranın üst satırında Arkadaşlar düğmesi; gelen istek varsa sayısı. */
export function FriendsButton() {
  const styles = useStyles(makeStyles);
  const count = useFriendsStore((s) => s.incomingRequests.length);
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        router.navigate('/friends');
      }}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={count ? `Arkadaşlar, ${count} yeni istek` : 'Arkadaşlar'}
      style={({ pressed }) => [styles.friends, pressed && { opacity: 0.6 }]}>
      <Text style={styles.friendsIcon}>👥</Text>
      {count ? (
        <View style={styles.dot}>
          <Text style={styles.dotText}>{count > 9 ? '9+' : count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.sm,
      marginHorizontal: S.sm,
      marginTop: S.sm,
      paddingVertical: S.sm,
      paddingHorizontal: S.md,
      borderRadius: t.r.md,
      backgroundColor: t.surface,
      borderWidth: t.edge(2),
      borderColor: t.accent,
      ...t.panel(),
    },
    wave: { fontSize: 20 },
    text: { flex: 1, minWidth: 0, color: t.text, fontSize: 14, lineHeight: 19 },
    name: { fontWeight: '800' },
    more: { color: t.textDim },
    btn: { minHeight: 40, paddingHorizontal: S.md, borderRadius: t.r.pill, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' },
    btnText: { color: t.onAccent, fontSize: 13, fontWeight: '800' },
    friends: { minWidth: 40, height: 38, alignItems: 'center', justifyContent: 'center' },
    friendsIcon: { fontSize: 21 },
    dot: { position: 'absolute', top: 0, right: 0, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: t.round(9), backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' },
    dotText: { color: t.onAccent, fontSize: 12, lineHeight: 14, fontWeight: '900' },
  });
