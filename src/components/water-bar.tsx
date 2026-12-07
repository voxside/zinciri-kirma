// Kenardaki su barı: ince cam tüp, içinde turkuaz su. Dokununca küçük pencere açılır: +1 Bardak (250 ml), +Yarım Şişe
// (500 ml), geri al (−250 ml) ve günlük hedef (varsayılan 2,5 L). Her gün sıfırdan başlar; kayıt ayarlarda durur ve
// diğer cihazlara gider (src/shared/water.ts, src/store/settings-store.ts). Ana sekmelerde görünür; fanusu ve alt menüyü
// kapatmaz: telefonda en sol kenarda ince (içerik 16 px'ten başlar, üstüne binmez), geniş ekranda içerik sütununun
// hemen solunda (Gelişim'de iki sütunlu düzen hesaba katılır).

import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { haptic } from '@/lib/haptics';
import { clampWaterGoal, WATER_GOAL } from '@/shared/settings';
import { GLASS_ML, HALF_BOTTLE_ML, litres, waterRatio, waterStatus } from '@/shared/water';
import { useAppStore } from '@/store/app-store';
import { addWater, setPrefs, usePrefs, useWater } from '@/store/settings-store';
import { useStyles, useTheme } from '@/theme/theme-context';

/** Barın göründüğü ana sekmeler */
const TABS = ['/', '/lists', '/calendar', '/interests', '/memory'];
const TUBE_W = 14;
/** Telefonda tüp daha ince: içerik kenarına (16 px) binmesin */
const TUBE_W_NARROW = 10;
/** Gelişim geniş ekranda iki sütun (src/app/interests.tsx) */
const INTERESTS_TWO_COLUMNS = 900;
const TEAL = '#2DD4BF';

const WAVE = { from: { transform: [{ translateX: 0 }] }, to: { transform: [{ translateX: -TUBE_W }] } } as const;
const GLOW = { '0%': { opacity: 0, transform: [{ scale: 0.6 }] }, '35%': { opacity: 1, transform: [{ scale: 1.25 }] }, '100%': { opacity: 0.55, transform: [{ scale: 1 }] } } as const;
const FLOAT = { from: { opacity: 1, transform: [{ translateY: 0 }] }, to: { opacity: 0, transform: [{ translateY: -28 }] } } as const;

export function WaterBar() {
  const path = usePathname();
  if (!TABS.includes(path)) return null;
  return <Bar path={path} />;
}

function Bar({ path }: { path: string }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const today = useAppStore((s) => s.today);
  const ml = useWater(today);
  const { waterGoal } = usePrefs();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  /** Son eklemenin kısa "+250 ml" işareti */
  const [bump, setBump] = useState<{ n: number; ml: number } | null>(null);
  const ratio = waterRatio(ml, waterGoal);
  const full = ml >= waterGoal;

  const tubeH = Math.round(Math.min(220, Math.max(130, height * 0.26)));
  const top = Math.round(Math.max(insets.top + 150, height * 0.27));
  // İçerik sütununun yanındaki boşluk yeterliyse tüp oraya, değilse ekranın en soluna (ince) yerleşir.
  const column = path === '/interests' && width >= INTERESTS_TWO_COLUMNS ? MaxContentWidth * 2 : MaxContentWidth;
  const gutter = (width - Math.min(width, column)) / 2;
  const wide = gutter >= TUBE_W + 40;
  const tubeW = wide ? TUBE_W : TUBE_W_NARROW;
  const left = wide ? Math.round(gutter - TUBE_W - 22) : Math.max(3, insets.left + 3);
  const inner = tubeH - 4;
  const level = useAnimatedStyle(() => ({ height: withTiming(inner * ratio, { duration: reduced ? 0 : 900, easing: Easing.out(Easing.cubic) }) }), [inner, ratio, reduced]);
  const deep = t.mode === 'night' ? '#5EEAD4' : t.primaryDeep;

  const add = (delta: number) => {
    haptic.tap();
    if (addWater(today, delta) && delta > 0) setBump((b) => ({ n: (b?.n ?? 0) + 1, ml: delta }));
  };
  // "+250" işareti 1 sn sonra kalkar (hareket azaltmada animasyon olmadığı için kendiliğinden sönmez)
  useEffect(() => {
    if (!bump) return;
    const id = setTimeout(() => setBump(null), 1100);
    return () => clearTimeout(id);
  }, [bump]);

  return (
    <>
      {open ? <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessibilityLabel="Su penceresini kapat" /> : null}
      <View style={[styles.wrap, { left, top }]} pointerEvents="box-none">
        <Pressable
          onPress={() => {
            haptic.tap();
            setOpen((o) => !o);
          }}
          hitSlop={{ left: 14, right: 14, top: 8, bottom: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`Su: ${litres(ml)} / ${litres(waterGoal)}. Su eklemek için dokun.`}
          accessibilityState={{ expanded: open }}
          style={({ pressed }) => [styles.hit, pressed && { opacity: 0.8 }]}>
          <Drop color={full ? t.gold : TEAL} />
          <View style={[styles.tube, { width: tubeW, height: tubeH, borderRadius: t.round(tubeW / 2) }, full && styles.tubeFull]} nativeID="zk-water">
            {full ? <Animated.View key="glow" style={[styles.glow, !reduced && { animationName: GLOW, animationDuration: '1.2s', animationFillMode: 'forwards' }]} /> : null}
            <Animated.View style={[styles.water, level]}>
              {ratio > 0 ? (
                <Animated.View style={[styles.wave, !reduced && { animationName: WAVE, animationDuration: '2.4s', animationIterationCount: 'infinite', animationTimingFunction: 'linear' }]}>
                  <Svg width={TUBE_W * 2} height={6}>
                    <Path d={`M0 3 Q ${TUBE_W / 4} 0 ${TUBE_W / 2} 3 T ${TUBE_W} 3 T ${TUBE_W * 1.5} 3 T ${TUBE_W * 2} 3 V 6 H 0 Z`} fill={TEAL} />
                  </Svg>
                </Animated.View>
              ) : null}
            </Animated.View>
            {[0.25, 0.5, 0.75].map((k) => (
              <View key={k} style={[styles.tick, { bottom: inner * k }]} />
            ))}
            <View style={styles.shine} />
          </View>
          {bump ? (
            <Animated.Text key={bump.n} style={[styles.bump, { color: deep }, !reduced && { animationName: FLOAT, animationDuration: '1s', animationFillMode: 'forwards' }]}>
              +{bump.ml}
            </Animated.Text>
          ) : null}
        </Pressable>

        {open ? (
          <View style={[styles.pop, { left: tubeW + 14 }]} accessibilityViewIsModal>
            <View style={styles.popHead}>
              <Text style={styles.popTitle}>Su</Text>
              <Text style={styles.popAmount}>
                <Text style={{ color: deep }}>{litres(ml)}</Text> / {litres(waterGoal)}
              </Text>
            </View>
            <Text style={[styles.popStatus, full && { color: t.mode === 'night' ? t.gold : t.course }]}>{waterStatus(ml, waterGoal)}</Text>
            <View style={styles.addRow}>
              <AddButton label="+1 Bardak" sub={`${GLASS_ML} ml`} color={deep} icon={<GlassIcon color={deep} />} onPress={() => add(GLASS_ML)} />
              <AddButton label="+Yarım Şişe" sub={`${HALF_BOTTLE_ML} ml`} color={deep} icon={<BottleIcon color={deep} />} onPress={() => add(HALF_BOTTLE_ML)} />
            </View>
            <View style={styles.footRow}>
              <Pressable
                disabled={ml === 0}
                hitSlop={6}
                onPress={() => add(-GLASS_ML)}
                accessibilityRole="button"
                accessibilityLabel="Geri al, 250 mililitre çıkar"
                style={({ pressed }) => [styles.small, ml === 0 && { opacity: 0.4 }, pressed && { opacity: 0.6 }]}>
                <Text style={styles.smallText}>Geri al −{GLASS_ML}</Text>
              </Pressable>
              <View style={styles.goal}>
                <Text style={styles.goalLabel}>Hedef</Text>
                <Step label="−" a11y="Hedefi azalt" disabled={waterGoal <= WATER_GOAL.min} onPress={() => setPrefs({ waterGoal: clampWaterGoal(waterGoal - WATER_GOAL.step) })} />
                <Text style={styles.goalValue}>{litres(waterGoal)}</Text>
                <Step label="+" a11y="Hedefi artır" disabled={waterGoal >= WATER_GOAL.max} onPress={() => setPrefs({ waterGoal: clampWaterGoal(waterGoal + WATER_GOAL.step) })} />
              </View>
            </View>
          </View>
        ) : null}
      </View>
    </>
  );
}

function AddButton({ label, sub, color, icon, onPress }: { label: string; sub: string; color: string; icon: React.ReactNode; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}, ${sub}`} style={({ pressed }) => [styles.add, pressed && { transform: [{ scale: 0.96 }], opacity: 0.85 }]}>
      {icon}
      <Text style={[styles.addLabel, { color }]}>{label}</Text>
      <Text style={styles.addSub}>{sub}</Text>
    </Pressable>
  );
}

function Step({ label, a11y, disabled, onPress }: { label: string; a11y: string; disabled: boolean; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      disabled={disabled}
      hitSlop={8}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [styles.step, disabled && { opacity: 0.35 }, pressed && { opacity: 0.6 }]}>
      <Text style={styles.stepText}>{label}</Text>
    </Pressable>
  );
}

const Drop = ({ color }: { color: string }) => (
  <Svg width={16} height={18} viewBox="0 0 16 18">
    <Path d="M8 1C8 1 2 7.6 2 11.4a6 6 0 0 0 12 0C14 7.6 8 1 8 1Z" fill={color} />
    <Path d="M5.4 11.6a2.6 2.6 0 0 0 2.2 2.6" stroke="#FFFFFF" strokeOpacity={0.8} strokeWidth={1.4} strokeLinecap="round" fill="none" />
  </Svg>
);

const GlassIcon = ({ color }: { color: string }) => (
  <Svg width={22} height={24} viewBox="0 0 22 24">
    <Path d="M4 3h14l-1.7 17.2a2 2 0 0 1-2 1.8H7.7a2 2 0 0 1-2-1.8Z" stroke={color} strokeWidth={1.8} fill="none" strokeLinejoin="round" />
    <Path d="M5.4 11h11.2l-0.9 9.1a1 1 0 0 1-1 0.9H7.3a1 1 0 0 1-1-0.9Z" fill={TEAL} opacity={0.85} />
  </Svg>
);

const BottleIcon = ({ color }: { color: string }) => (
  <Svg width={22} height={24} viewBox="0 0 22 24">
    <Path d="M9 2h4v3.2l2.4 3V20a2 2 0 0 1-2 2H8.6a2 2 0 0 1-2-2V8.2L9 5.2Z" stroke={color} strokeWidth={1.8} fill="none" strokeLinejoin="round" />
    <Path d="M7.6 14h6.8v6a1 1 0 0 1-1 1H8.6a1 1 0 0 1-1-1Z" fill={TEAL} opacity={0.85} />
  </Svg>
);

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrap: { position: 'absolute', zIndex: 20 },
    hit: { alignItems: 'center', gap: 3 },
    tube: {
      width: TUBE_W,
      borderRadius: t.round(TUBE_W / 2),
      borderWidth: t.edge(1),
      borderColor: t.mode === 'night' ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.85)',
      backgroundColor: t.mode === 'night' ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.28)',
      overflow: 'hidden',
      boxShadow: '0px 2px 6px rgba(11,59,68,0.2)',
    },
    tubeFull: { borderColor: t.gold, boxShadow: '0px 0px 12px rgba(251,191,36,0.75)' },
    glow: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(251,191,36,0.28)' },
    water: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(45,212,191,0.9)' },
    wave: { position: 'absolute', left: 0, top: -5, width: TUBE_W * 2, height: 6 },
    tick: { position: 'absolute', right: 0, width: 4, height: 1, backgroundColor: 'rgba(255,255,255,0.7)' },
    shine: { position: 'absolute', left: 3, top: 6, bottom: 6, width: 2, borderRadius: t.round(1), backgroundColor: 'rgba(255,255,255,0.45)' },
    bump: { position: 'absolute', top: -18, left: -6, width: 40, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
    pop: {
      position: 'absolute',
      top: -8,
      width: 272,
      gap: S.sm,
      padding: S.md,
      borderRadius: t.r.lg,
      backgroundColor: t.sheetBg,
      ...t.sheet(),
    },
    popHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: S.sm },
    popTitle: { color: t.text, ...t.type.title },
    popAmount: { color: t.textDim, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
    popStatus: { color: t.textDim, fontSize: 13, fontWeight: '700' },
    addRow: { flexDirection: 'row', gap: S.sm },
    add: { flex: 1, minHeight: 64, justifyContent: 'center', alignItems: 'center', gap: 2, paddingVertical: S.sm, borderRadius: t.r.md, backgroundColor: 'rgba(45,212,191,0.18)' },
    addLabel: { fontSize: 14, fontWeight: '800' },
    addSub: { color: t.textDim, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
    footRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: S.sm },
    small: { minHeight: 36, justifyContent: 'center', paddingHorizontal: S.md, borderRadius: t.r.pill, backgroundColor: t.well },
    smallText: { color: t.textDim, fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
    goal: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    goalLabel: { color: t.textDim, fontSize: 12, fontWeight: '800' },
    goalValue: { color: t.text, fontSize: 13, fontWeight: '800', minWidth: 42, textAlign: 'center', fontVariant: ['tabular-nums'] },
    step: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: t.round(18), backgroundColor: t.well },
    stepText: { color: t.text, fontSize: 16, fontWeight: '800', lineHeight: 18 },
  });
