// Zincir kırılınca: cam çatlar, dağılır, satın alınan figürler yerçekimiyle düşer; sonra sade bir davet kalır.
// Hareket kapalıysa yalnızca davet görünür.

import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { CoinArt } from '@/glass/creatures';
import { useGame } from '@/hooks/use-game';
import { type LossEvent, showBroken, useLoss } from '@/hooks/use-loss';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { haptic } from '@/lib/haptics';
import { useStyles } from '@/theme/theme-context';
import { Shatter } from './shatter';

export function BreakFx() {
  const home = usePathname() === '/';
  const { event, done } = useLoss();
  if (!event || !home) return null;
  return <Break key={event.day} event={event} onDone={done} />;
}

function Break({ event, onDone }: { event: LossEvent; onDone: () => void }) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [over, setOver] = useState(reduced);
  const { repairCost } = useGame();
  useEffect(() => {
    if (over) showBroken(event.day);
  }, [over, event.day]);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onDone} statusBarTranslucent>
      <View style={styles.fill} accessibilityViewIsModal>
        {over ? (
          <View style={[styles.wrap, { paddingBottom: insets.bottom + S.xl }]}>
            <View style={styles.backdrop} />
            <View style={styles.card} accessibilityRole="alert" accessibilityLiveRegion="assertive">
              <Text style={styles.title}>
                {event.count > 0
                  ? 'Zincir kırıldı, yoldaşların düştü — bakiyen korundu, yeniden inşa et'
                  : 'Zincir kırıldı — bakiyen korundu, yeniden inşa et'}
              </Text>
              <View style={styles.row}>
                <CoinArt px={2.4} />
                <Text style={styles.coins}>{event.coins.toLocaleString('tr-TR')} Halka</Text>
                {event.count > 0 ? <Text style={styles.lost}>{event.count} ürün düştü</Text> : null}
              </View>
              <Pressable
                onPress={() => {
                  haptic.tap();
                  onDone();
                }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.btn, pressed && { opacity: 0.75 }]}>
                <Text style={styles.btnText}>{repairCost ? `Onarıma geç · ${repairCost} Halka` : 'Devam'}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <Shatter worn={event.worn} placed={event.placed} seed={event.day} onEnd={() => setOver(true)} />
        )}
      </View>
    </Modal>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    fill: { flex: 1 },
    wrap: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: S.lg },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: t.backdrop },
    card: {
      width: '100%',
      maxWidth: MaxContentWidth - S.lg * 2,
      alignSelf: 'center',
      gap: S.md,
      padding: S.lg,
      borderRadius: t.r.lg,
      borderWidth: t.edge(1),
      borderColor: t.border,
      backgroundColor: t.sheetBg,
      ...t.sheet(),
    },
    title: { color: t.text, fontSize: 18, lineHeight: 25, fontWeight: '800' },
    row: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    coins: { color: t.text, ...t.type.num, fontSize: 18 },
    lost: { color: t.textDim, fontSize: 14, fontWeight: '700', marginLeft: 'auto' },
    btn: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: t.r.pill, backgroundColor: t.accent },
    btnText: { color: t.onAccent, fontSize: 16, fontWeight: '800' },
  });
