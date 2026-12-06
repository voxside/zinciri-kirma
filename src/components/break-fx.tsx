// Zincir kırılınca: cam çatlar, dağılır, balıklar ve figürler yerçekimiyle düşer ve ekranın dibinde ters dönmüş, cansız
// yatar. Üstlerinde tek, büyük bir baloncuk çıkar; davet kartı yukarıda durur. Hareket kapalıysa figürler doğrudan yerdedir.

import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { CoinArt } from '@/glass/creatures';
import { useGame } from '@/hooks/use-game';
import { type LossEvent, useLoss } from '@/hooks/use-loss';
import { usePixelScene } from '@/hooks/use-pixel-scene';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useCreativeOn } from '@/lib/creative';
import { haptic } from '@/lib/haptics';
import { useStyles, useTheme } from '@/theme/theme-context';
import { Shatter } from './shatter';

const START_MS = 480;
/** Yerde yatan balıkların sitemi (harfi harfine) */
export const FALLEN_LINE = ['Gardaş', ' niye canımıza kıydın la'] as const;

const POP = {
  '0%': { opacity: 0, transform: [{ scale: 0.3 }, { translateY: 30 }] },
  '60%': { opacity: 1, transform: [{ scale: 1.08 }, { translateY: -4 }] },
  '100%': { opacity: 1, transform: [{ scale: 1 }, { translateY: 0 }] },
} as const;
const WOBBLE = { '0%': { transform: [{ rotate: '0deg' }] }, '25%': { transform: [{ rotate: '-1.5deg' }] }, '75%': { transform: [{ rotate: '1.5deg' }] }, '100%': { transform: [{ rotate: '0deg' }] } } as const;

export function BreakFx() {
  const home = usePathname() === '/';
  const { event, over, done } = useLoss();
  if (!event || !home) return null;
  return <Break key={event.id} event={event} onOver={over} onDone={done} />;
}

function Break({ event, onOver, onDone }: { event: LossEvent; onOver: () => void; onDone: () => void }) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [over, setOver] = useState(false);
  /** Düşen yığının üst kenarı: baloncuk bunun üstünde çıkar */
  const [pileTop, setPileTop] = useState<number | null>(null);
  // Balıklar ekranın dibinde yatar (alt menünün üstüne, güvenli alanın içine).
  const floor = Math.round(height - insets.bottom - 26);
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
        {over ? <View style={styles.backdrop} /> : null}
        {go || reduced ? <Shatter seed={event.id} pixel={pixel} floor={floor} still={reduced} onLanded={setPileTop} onEnd={() => setOver(true)} /> : null}
        {pileTop !== null ? <FallenBubble bottom={pileTop - 14} still={reduced} /> : null}
        {over ? (
          <View style={[styles.wrap, { paddingTop: insets.top + S.lg }]}>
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
        ) : null}
      </View>
    </Modal>
  );
}

/** Yerde yatan balıkların üstünden çıkan tek, büyük konuşma baloncuğu. `bottom`: baloncuğun alt kenarı (ekran y). */
function FallenBubble({ bottom, still }: { bottom: number; still: boolean }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View pointerEvents="none" style={[styles.bubbleZone, { height: Math.max(120, bottom) }]}>
      <Animated.View
        nativeID="zk-fallen-bubble"
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        style={[styles.bubble, !still && { animationName: POP, animationDuration: '0.5s', animationTimingFunction: 'ease-out', animationFillMode: 'both' }]}>
        <Animated.Text style={[styles.bubbleText, !still && { animationName: WOBBLE, animationDuration: '1.6s', animationDelay: '0.5s', animationIterationCount: 2, animationTimingFunction: 'ease-in-out' }]}>
          <Text style={{ color: t.accentDeep }}>{FALLEN_LINE[0]}</Text>
          {FALLEN_LINE[1]}
        </Animated.Text>
        <View style={styles.tail} />
      </Animated.View>
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    fill: { flex: 1 },
    wrap: { ...StyleSheet.absoluteFill, justifyContent: 'flex-start', paddingHorizontal: S.lg },
    bubbleZone: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: S.lg },
    bubble: {
      maxWidth: 330,
      paddingVertical: S.lg,
      paddingHorizontal: S.xl,
      borderRadius: t.r.lg,
      backgroundColor: '#FFFFFF',
      boxShadow: '0px 8px 22px rgba(0,0,0,0.3)',
    },
    bubbleText: { color: '#14192D', fontSize: 27, lineHeight: 33, fontWeight: '800', letterSpacing: -0.4, textAlign: 'center' },
    tail: { position: 'absolute', bottom: -9, left: '50%', marginLeft: -10, width: 20, height: 20, backgroundColor: '#FFFFFF', transform: [{ rotate: '45deg' }] },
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
