// Karşılama ve ilk kurulum ekranlarının ortak parçaları: çift renkli başlık, hap düğme, üst ilerleme çubuğu, saat
// tekerleği ve gece manzarası. Ekranlar: src/components/auth-screen.tsx, src/components/onboarding.tsx

import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, Platform, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { mouseDrag, scrollNode } from '@/lib/mouse-drag';
import { HOUR_VALUES, loopLength, loopStart, minuteValues, needsRecenter, recenter, stepValue, wrapIndex } from '@/shared/wheel-loop';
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
// Sonsuz döner: 22 → 23 → 00 → 01 ve tersi, uçta durmadan (hesap: src/shared/wheel-loop.ts). Telefonda parmakla
// savrulur, masaüstünde fare tekerleği ve sürükleme çalışır; kaydırma arkadaki sayfaya geçmez.
const ITEM = 52;
const ROWS = 5;
const SETTLE_MS = 140;
const pad = (n: number) => String(n).padStart(2, '0');

/** "HH:MM" → [saat, adıma (5 ya da 1 dk) yuvarlanmış dakika] */
export function splitHm(v: string, step: 1 | 5 = 5): [number, number] {
  const [h, m] = v.split(':').map(Number);
  const mm = Math.round((Number.isFinite(m) ? m : 0) / step) * step;
  return [Number.isFinite(h) ? (h + (mm === 60 ? 1 : 0)) % 24 : 8, mm % 60];
}

/** Tekerlek ölçüsü: kurulumda büyük (5 satır), görev penceresinde küçük (3 satır) */
const WHEEL = { large: { item: ITEM, rows: ROWS, font: 30, width: 92 }, compact: { item: 42, rows: 3, font: 24, width: 76 } } as const;
type WheelSize = keyof typeof WHEEL;

function Wheel({ values, value, onChange, label, size = 'large' }: { values: readonly number[]; value: number; onChange: (v: number) => void; label: string; size?: WheelSize }) {
  const { item, rows, font, width } = WHEEL[size];
  const n = values.length;
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const ref = useRef<ScrollViewInstance>(null);
  const list = useMemo(() => Array.from({ length: loopLength(n) }, (_, i) => values[i % n]), [values, n]);
  const [live, setLive] = useState(() => loopStart(n, Math.max(0, values.indexOf(value))));
  /** Tekerleğin durduğu satır (orta kopyada) */
  const pos = useRef(live);
  /** Dışarıdaki güncel değer */
  const latest = useRef(value);
  const moving = useRef(false);
  const ready = useRef(false);
  const dragAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const jump = (i: number, animated: boolean) => ref.current?.scrollTo({ y: i * item, animated });
  useEffect(() => () => clearTimeout(timer.current), []);

  // Dışarıdan değişen değer (ör. zaman panelinde ilerleyen saat) tekerleği oraya taşır; kaydırılırken beklenir.
  useEffect(() => {
    latest.current = value;
    if (!ready.current || moving.current || values[wrapIndex(pos.current, n)] === value) return;
    const vi = values.indexOf(value);
    if (vi < 0) return;
    pos.current = loopStart(n, vi);
    ref.current?.scrollTo({ y: pos.current * item, animated: false });
  }, [value, values, n, item]);

  // Masaüstü: fareyle sürükleme; kaydırma arkadaki sayfaya taşmaz.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = scrollNode(ref.current);
    if (!node) return;
    node.style.overscrollBehavior = 'contain';
    return mouseDrag(node, 'y', { onEnd: () => (dragAt.current = Date.now()) });
  }, []);

  const settle = (y: number) => {
    const i = Math.max(0, Math.min(list.length - 1, Math.round(y / item)));
    // Önce satıra otur; oturunca kaydırma olayı bunu yeniden çağırır.
    if (Math.abs(y - i * item) > 1) return jump(i, true);
    moving.current = false;
    pos.current = i;
    const v = values[wrapIndex(i, n)];
    // Orta kopyanın dışına çıkıldıysa aynı değerin ortadaki yerine sessizce geç: görüntü değişmez, uç hiç gelmez.
    if (needsRecenter(i, n)) {
      pos.current = recenter(i, n);
      jump(pos.current, false);
    }
    if (v === latest.current) return;
    haptic.tap();
    onChange(v);
    // Değer kabul edilmezse (ör. uyanma saati uyuma saatiyle aynı) tekerlek eski değere döner.
    setTimeout(() => {
      const now = latest.current;
      const vi = values.indexOf(now);
      if (now === v || vi < 0 || moving.current) return;
      pos.current = loopStart(n, vi);
      jump(pos.current, true);
    }, 80);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!ready.current) return;
    const y = e.nativeEvent.contentOffset.y;
    moving.current = true;
    setLive(Math.max(0, Math.min(list.length - 1, Math.round(y / item))));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => settle(y), SETTLE_MS);
  };

  return (
    <View
      style={[styles.wheel, { width, height: item * rows }]}
      accessible
      accessibilityLabel={label}
      aria-valuenow={value}
      aria-valuetext={pad(value)}
      accessibilityRole="adjustable"
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(stepValue(values, value, e.nativeEvent.actionName === 'decrement' ? -1 : 1))}>
      <View pointerEvents="none" style={[styles.band, { borderColor: t.accent, top: item * ((rows - 1) / 2), height: item }]} />
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        nestedScrollEnabled
        snapToInterval={Platform.OS === 'web' ? undefined : item}
        decelerationRate={Platform.OS === 'web' ? undefined : 'fast'}
        onScroll={onScroll}
        onLayout={() => {
          // Açılışta seçili değere (orta kopyada) atla; kaydırma olayı bu sırada değer değiştirmesin.
          jump(pos.current, false);
          setTimeout(() => (ready.current = true), 60);
        }}
        contentContainerStyle={{ paddingVertical: item * ((rows - 1) / 2) }}>
        {list.map((v, i) => {
          const d = Math.abs(i - live);
          return (
            <Pressable
              key={i}
              onPress={() => Date.now() - dragAt.current > 300 && jump(i, true)}
              style={[styles.wheelItem, { height: item }]}
              accessibilityElementsHidden
              importantForAccessibility="no">
              <Text style={[styles.wheelText, { fontSize: font, opacity: d === 0 ? 1 : d === 1 ? 0.45 : 0.18 }, d === 0 && { color: t.text }]}>{pad(v)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/**
 * Aşağı-yukarı kaydırılan sonsuz saat seçici (saat · dakika). `compact`: görev penceresinde 3 satır. `minuteStep`:
 * dakika adımı (görevlerde 5, zaman panelinde 1).
 */
export function TimeWheel({ value, onChange, compact, minuteStep = 5 }: { value: string; onChange: (v: string) => void; compact?: boolean; minuteStep?: 1 | 5 }) {
  const styles = useStyles(makeStyles);
  const [h, m] = splitHm(value, minuteStep);
  const minutes = useMemo(() => minuteValues(minuteStep), [minuteStep]);
  const size: WheelSize = compact ? 'compact' : 'large';
  return (
    <View style={styles.wheels}>
      <Wheel label="Saat" size={size} values={HOUR_VALUES} value={h} onChange={(nh) => onChange(`${pad(nh)}:${pad(m)}`)} />
      <Text style={[styles.colon, compact && { fontSize: WHEEL.compact.font }]}>:</Text>
      <Wheel label="Dakika" size={size} values={minutes} value={m} onChange={(nm) => onChange(`${pad(h)}:${pad(nm)}`)} />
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
