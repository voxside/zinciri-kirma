// Ana sayfanın tek seferlik, kapatılabilir kısa notları: oyunun açılması ve esneme günü.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { addDays, weekStart } from '@/shared/day-plan';
import { useAppStore } from '@/store/app-store';
import { setPrefs } from '@/store/settings-store';
import { useStyles } from '@/theme/theme-context';

function Note({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.box} accessibilityRole="summary">
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.text}>{text}</Text>
      </View>
      <Pressable
        onPress={() => {
          haptic.tap();
          onClose();
        }}
        accessibilityRole="button"
        style={({ pressed }) => [styles.ok, pressed && { opacity: 0.6 }]}>
        <Text style={styles.okText}>Tamam</Text>
      </Pressable>
    </View>
  );
}

/** İlk görev bitince: seviye, TP ve Halka'nın ne olduğu tek cümleyle. */
export function GameIntro() {
  return (
    <Note
      title="İlk görevin tamam!"
      text="Görev bitirdikçe TP toplar, seviye atlarsın. Günü doldurunca Halka kazanırsın; Halka ile marketten figür alırsın."
      onClose={() => setPrefs({ gameShown: true })}
    />
  );
}

const FLEX_SEEN = 'zinciri-kirma/flex-seen';
const seenFlex = () => {
  try {
    return globalThis.localStorage?.getItem(FLEX_SEEN) ?? '';
  } catch {
    return '';
  }
};

/** Bu hafta esneme günü kullanıldıysa bir kez: zincir sağlam, hak pazartesi yenilenir. */
export function FlexNotice() {
  const today = useAppStore((s) => s.today);
  const day = useAppStore((s) => {
    for (let d = weekStart(s.today); d < s.today; d = addDays(d, 1)) if (s.chainDays[d]?.status === 'frozen') return d;
    return null;
  });
  const [seen, setSeen] = useState(seenFlex);
  if (!day || seen === day) return null;
  return (
    <Note
      title="Zincir sağlam"
      text={`${day === addDays(today, -1) ? 'Dün' : 'Bu hafta kaçırdığın gün'} esneme günü sayıldı. Haftada bir gün hakkın var, pazartesi yenilenir.`}
      onClose={() => {
        try {
          globalThis.localStorage?.setItem(FLEX_SEEN, day);
        } catch {}
        setSeen(day);
      }}
    />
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
      borderColor: t.primary,
      backgroundColor: t.surface,
      ...t.panel(),
    },
    title: { color: t.text, fontSize: 14, fontWeight: '800' },
    text: { color: t.textDim, fontSize: 13, lineHeight: 18, marginTop: 1 },
    ok: { minHeight: 36, paddingHorizontal: S.md, borderRadius: t.r.pill, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' },
    okText: { color: t.text, fontSize: 14, fontWeight: '800' },
  });
