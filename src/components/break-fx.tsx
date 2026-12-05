// Zincir kırılınca: cam çatlar, dağılır, satın alınan figürler yerçekimiyle düşer; sonra sade bir davet kalır.
// Hareket kapalıysa yalnızca davet görünür.

import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { CoinArt } from '@/glass/creatures';
import { useGame } from '@/hooks/use-game';
import { type LossEvent, useLoss } from '@/hooks/use-loss';
import { usePixelScene } from '@/hooks/use-pixel-scene';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useCreativeOn } from '@/lib/creative';
import { haptic } from '@/lib/haptics';
import { useStyles } from '@/theme/theme-context';
import { Shatter } from './shatter';

const START_MS = 480;

export function BreakFx() {
  const home = usePathname() === '/';
  const { event, over, done } = useLoss();
  if (!event || !home) return null;
  return <Break key={event.id} event={event} onOver={over} onDone={done} />;
}

function Break({ event, onOver, onDone }: { event: LossEvent; onOver: () => void; onDone: () => void }) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [over, setOver] = useState(reduced);
  const { repairCost } = useGame();
  const creative = useCreativeOn();
  const [lost] = useState(event.count);
  const pixel = usePixelScene();
  // Açık panel kapansın, göz halkaya gelsin; sonra kırılsın.
  const [go, setGo] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setGo(true), START_MS);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    if (over) onOver();
    // Efekt bitince bir kez
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onDone} statusBarTranslucent>
      <View style={styles.fill} accessibilityViewIsModal>
        {over ? (
          <View style={[styles.wrap, { paddingBottom: insets.bottom + S.xl }]}>
            <View style={styles.backdrop} />
            <View style={styles.card} accessibilityRole="alert" accessibilityLiveRegion="assertive">
              <Text style={styles.title}>{creative ? 'Yaratıcı Mod: zincir kırıldı, figürler düştü. Gerçek hesabın değişmedi.' : 'Zincir koptu. Olur böyle günler.'}</Text>
              {creative ? null : (
                <Text style={styles.sub}>
                  {repairCost ? 'Görev bitirip Halka topla, zinciri onarabilirsin.' : 'Bugün tek küçük bir görevle yeniden başla.'} Takvimdeki geçmiş günlerin silinmedi.
                </Text>
              )}
              {creative ? null : <View style={styles.row}>
                <Text style={styles.coins}>Seviye 1</Text>
                <Text style={styles.coins}>0 TP</Text>
                <CoinArt px={2.4} />
                <Text style={styles.coins}>0 Halka</Text>
                {lost > 0 ? <Text style={styles.lost}>{lost} ürün düştü</Text> : null}
              </View>}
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
        ) : !go ? null : (
          <Shatter seed={event.id} pixel={pixel} onEnd={() => setOver(true)} />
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
    sub: { color: t.textDim, fontSize: 15, lineHeight: 21 },
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm },
    coins: { color: t.text, ...t.type.num, fontSize: 18 },
    lost: { color: t.textDim, fontSize: 14, fontWeight: '700', marginLeft: 'auto' },
    btn: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: t.r.pill, backgroundColor: t.accent },
    btnText: { color: t.onAccent, fontSize: 16, fontWeight: '800' },
  });
