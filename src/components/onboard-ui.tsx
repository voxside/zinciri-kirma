// Karşılama ve ilk kurulum ekranlarının ortak parçaları: çift renkli başlık, hap düğme, üst ilerleme çubuğu, saat
// tekerleği ve gece manzarası. Ekranlar: src/components/auth-screen.tsx, src/components/onboarding.tsx

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { useStyles, useTheme } from '@/theme/theme-context';

/** Büyük, kalın başlık: ilk kısım vurgu renginde, kalanı ana metin renginde (ör. "Ne kadar" + " süre?"). */
export function TwoTone({ lead, rest, center }: { lead: string; rest: string; center?: boolean }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <Text style={[styles.headline, center && styles.center]} accessibilityRole="header">
      <Text style={{ color: t.accent }}>{lead}</Text>
      {rest}
    </Text>
  );
}

export function Subtitle({ children, center }: { children: ReactNode; center?: boolean }) {
  const styles = useStyles(makeStyles);
  return <Text style={[styles.subtitle, center && styles.center]}>{children}</Text>;
}

/** Tam genişlikte, yuvarlatılmış ana aksiyon düğmesi. */
export function PillButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.pill, { backgroundColor: t.accent }, disabled && styles.pillOff, pressed && styles.pressed]}>
      <Text style={styles.pillText}>{label}</Text>
    </Pressable>
  );
}

export function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={10} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

/** Üstte geri düğmesi ve yatay ilerleme çubuğu. */
export function ProgressTop({ value, onBack, right }: { value: number; onBack?: () => void; right?: ReactNode }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const [w, setW] = useState(0);
  const target = w * Math.max(0.04, Math.min(1, value));
  const fill = useAnimatedStyle(() => ({ width: withTiming(target, { duration: 320 }) }), [target]);
  return (
    <View style={styles.top}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Geri"
        disabled={!onBack}
        onPress={onBack}
        hitSlop={12}
        style={[styles.back, !onBack && styles.hidden]}>
        <Svg width={22} height={22} viewBox="0 0 24 24">
          <Path d="M20 12H5M11 5l-7 7 7 7" stroke={t.textDim} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Pressable>
      <View style={styles.track} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        <Animated.View style={[styles.fill, { backgroundColor: t.accent }, fill]} />
      </View>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

// ── Saat tekerleği ─────────────────────────────────────────────────────────
const ITEM = 52;
const ROWS = 5;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const pad = (n: number) => String(n).padStart(2, '0');

/** "HH:MM" → [saat, 5'e yuvarlanmış dakika] */
export function splitHm(v: string): [number, number] {
  const [h, m] = v.split(':').map(Number);
  const mm = Math.round((Number.isFinite(m) ? m : 0) / 5) * 5;
  return [Number.isFinite(h) ? (h + (mm === 60 ? 1 : 0)) % 24 : 8, mm % 60];
}

/** Tekerlek ölçüsü: kurulumda büyük (5 satır), görev penceresinde küçük (3 satır) */
const WHEEL = { large: { item: ITEM, rows: ROWS, font: 30, width: 92 }, compact: { item: 42, rows: 3, font: 24, width: 76 } } as const;
type WheelSize = keyof typeof WHEEL;

function Wheel({ values, value, onChange, label, size = 'large' }: { values: number[]; value: number; onChange: (v: number) => void; label: string; size?: WheelSize }) {
  const { item, rows, font, width } = WHEEL[size];
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const ref = useRef<ScrollViewInstance>(null);
  const [live, setLive] = useState(Math.max(0, values.indexOf(value)));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ready = useRef(false);

  const jump = (i: number, animated: boolean) => ref.current?.scrollTo({ y: i * item, animated });
  useEffect(() => () => clearTimeout(timer.current), []);

  const settle = (y: number) => {
    const i = Math.max(0, Math.min(values.length - 1, Math.round(y / item)));
    if (Math.abs(y - i * item) > 1) jump(i, true);
    if (values[i] !== value) {
      haptic.tap();
      onChange(values[i]);
    }
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!ready.current) return;
    const y = e.nativeEvent.contentOffset.y;
    setLive(Math.max(0, Math.min(values.length - 1, Math.round(y / item))));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => settle(y), 140);
  };

  return (
    <View style={[styles.wheel, { width, height: item * rows }]} accessible accessibilityLabel={`${label}: ${pad(value)}`} accessibilityRole="adjustable">
      <View pointerEvents="none" style={[styles.band, { borderColor: t.accent, top: item * ((rows - 1) / 2), height: item }]} />
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onLayout={() => {
          // Açılışta seçili değere atla (kaydırma olayı bu sırada değer değiştirmesin).
          jump(Math.max(0, values.indexOf(value)), false);
          setTimeout(() => (ready.current = true), 60);
        }}
        contentContainerStyle={{ paddingVertical: item * ((rows - 1) / 2) }}>
        {values.map((v, i) => {
          const d = Math.abs(i - live);
          return (
            <Pressable key={v} onPress={() => jump(i, true)} style={[styles.wheelItem, { height: item }]} accessibilityLabel={pad(v)}>
              <Text style={[styles.wheelText, { fontSize: font, opacity: d === 0 ? 1 : d === 1 ? 0.45 : 0.18 }, d === 0 && { color: t.text }]}>{pad(v)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Aşağı-yukarı kaydırılan saat seçici (saat · 5 dakikalık adım). `compact`: görev penceresinde 3 satır. */
export function TimeWheel({ value, onChange, compact }: { value: string; onChange: (v: string) => void; compact?: boolean }) {
  const styles = useStyles(makeStyles);
  const [h, m] = splitHm(value);
  const size: WheelSize = compact ? 'compact' : 'large';
  return (
    <View style={styles.wheels}>
      <Wheel label="Saat" size={size} values={HOURS} value={h} onChange={(nh) => onChange(`${pad(nh)}:${pad(m)}`)} />
      <Text style={[styles.colon, compact && { fontSize: WHEEL.compact.font }]}>:</Text>
      <Wheel label="Dakika" size={size} values={MINUTES} value={m} onChange={(nm) => onChange(`${pad(h)}:${pad(nm)}`)} />
    </View>
  );
}

// ── Gece manzarası ─────────────────────────────────────────────────────────
/** Sade, atmosferik illüstrasyon: yıldızlı gök, ışıyan ay, katmanlı tepeler. İçine karakter yerleştirilebilir. */
export function NightScene({ height, children }: { height: number; children?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ height, width: '100%', justifyContent: 'flex-end', alignItems: 'center' }}>
      <Svg width="100%" height={height} viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="zk-moon" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFF3C4" stopOpacity={0.9} />
            <Stop offset="0.35" stopColor="#FFD36B" stopOpacity={0.35} />
            <Stop offset="1" stopColor="#FFD36B" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={300} cy={70} r={70} fill="url(#zk-moon)" />
        <Circle cx={300} cy={70} r={16} fill="#FFF3C4" opacity={0.9} />
        {[
          [40, 40, 1.6],
          [90, 90, 1.1],
          [150, 30, 1.4],
          [210, 75, 1],
          [360, 140, 1.2],
          [20, 130, 1],
          [240, 20, 1.2],
        ].map(([x, y, r]) => (
          <Circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#FFFFFF" opacity={0.7} />
        ))}
        <Path d="M0 210 C 80 170, 150 190, 220 175 S 340 150, 400 175 L400 300 L0 300 Z" fill={t.surface2} opacity={0.55} />
        <Path d="M0 250 C 70 220, 160 235, 240 220 S 350 205, 400 225 L400 300 L0 300 Z" fill={t.primary} opacity={0.22} />
        <Path d="M0 275 C 90 255, 190 270, 280 258 S 370 250, 400 262 L400 300 L0 300 Z" fill="#06101C" opacity={0.75} />
      </Svg>
      {children}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    headline: { color: t.text, fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.6 },
    subtitle: { color: t.textDim, fontSize: 16, lineHeight: 23, fontWeight: '500', marginTop: S.md },
    center: { textAlign: 'center' },
    pill: { minHeight: 58, borderRadius: t.r.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S.xl },
    pillOff: { opacity: 0.4 },
    pillText: { color: '#1A1205', fontSize: 18, fontWeight: '800' },
    pressed: { opacity: 0.85 },
    link: { alignSelf: 'center', paddingVertical: S.md, paddingHorizontal: S.lg },
    linkText: { color: t.text, fontSize: 15, fontWeight: '700' },
    top: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 44 },
    back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    hidden: { opacity: 0 },
    track: { flex: 1, height: 10, borderRadius: t.r.pill, backgroundColor: t.surface2, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: t.r.pill },
    right: { minWidth: 36, alignItems: 'flex-end' },
    wheels: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.sm },
    wheel: { overflow: 'hidden' },
    band: {
      position: 'absolute',
      left: 0,
      right: 0,
      borderRadius: t.r.md,
      borderWidth: t.edge(2),
      backgroundColor: t.surface,
    },
    wheelItem: { alignItems: 'center', justifyContent: 'center' },
    wheelText: { color: t.textDim, fontWeight: '800', fontVariant: ['tabular-nums'] },
    colon: { color: t.text, fontSize: 30, fontWeight: '800' },
  });
