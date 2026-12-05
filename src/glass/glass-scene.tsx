// Cam ana sahne: gerçekçi metal zincir, cam küre içinde su dünyası (ana karakter ve ilgi alanı canlıları).
// Davranış öteki sahnelerle aynı: halkayı çevir, geçmiş güne dokun, canlıya dokun, sandığı aç.

import { useEffect, useMemo, useState } from 'react';
import { type LayoutChangeEvent, PixelRatio, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

import type { SceneProps } from '@/components/scene-types';
import { type Aquarium, AquaOverlay, AquaStage, FISH_SLOTS, useAquarium } from '@/components/aquarium';
import { CompanionSpot } from '@/components/companion-spot';
import { RepairSpot } from '@/components/repair-spot';
import { CartIcon, FlipIcon } from '@/components/icons';
import { fireLevel } from '@/components/streak-fire';
import type { Theme } from '@/constants/theme';
import type { Pet } from '@/hooks/use-pets';
import { useFlip } from '@/hooks/use-flip';
import { useLoadout } from '@/hooks/use-market';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useAppNow } from '@/lib/app-time';
import { isLinkIntact } from '@/lib/chain';
import { addDays } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { ChestSpot } from '@/pixel/chest-spot';
import { RING_PX } from '@/pixel/pixel-ring';
import { snap } from '@/pixel/pixel-sprite';
import { atmosphereAt } from '@/shared/atmosphere';
import type { CatMood } from '@/shared/game';
import { skyAt, skyMinute } from '@/shared/sky';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { ChainStatus } from '@/types/models';
import { type ChainFrame, layoutChain } from './chain-gl';
import { MetalCanvas } from './metal-canvas';
import { RingFrame } from './wardrobe';

const HISTORY = 9;
const PAD = 44;

interface Props extends SceneProps {
  /** null: zincir kırık, halkanın içi boş */
  mood: CatMood | null;
  pets: Pet[];
  onPet: (interestId: string) => void;
  onMarket: () => void;
}

const rgb01 = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];

export function GlassScene({ today, firstDay, chainDays, streak, face, onFlip, onInspect, front, back, alerts, mood, pets, onPet, onMarket }: Props) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  const now = useAppNow();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    // Bir-iki piksellik oynamalar sahneyi yeniden kurmasın.
    setSize((s) => (Math.abs(s.w - width) < 2 && Math.abs(s.h - height) < 2 ? s : { w: width, h: height }));
  };

  const flip = useFlip(face);
  const ringFrame = useLoadout().frame;

  const u = snap(Math.min(3, Math.max(1.4, (size.h - 60) / (RING_PX + 12)), Math.max(1.4, (size.w - 24) / RING_PX)));
  const ringW = RING_PX * u;
  const left = snap((size.w - ringW) / 2);
  // Altta boşluk: çerçeve ışığı ve onarım parıltısı halkanın dışına taşar, sahne kenarında düz kesilmesin.
  const top = snap(size.h - ringW - Math.max(14, ringW * 0.12));
  const canvasW = Math.ceil(ringW + PAD * 2);
  const canvasLeft = Math.round(left - PAD);
  const wire = 4.5 * u;
  const radius = 37 * u;
  const ringCy = top + ringW / 2;

  const shown = face === 'front' ? front : back;
  // Işık güneşi/ayı izler; dakikada bir güncellenir.
  const date = new Date(now);
  const minute = skyMinute(date.getHours() * 60 + date.getMinutes(), t.mode);
  const quarter = Math.floor(minute / 15) * 15;

  const links = useMemo(() => {
    if (!size.h) return [];
    return layoutChain(ringCy - radius, wire, u / 3, HISTORY).map((l, i) => {
      const day = addDays(today, -(i + 1));
      const state: ChainStatus | 'none' = day < firstDay ? 'none' : (chainDays[day]?.status ?? 'none');
      const energy = state === 'full' ? 0.75 + fireLevel(streak) * 0.05 : state === 'saved' ? 0.55 : state === 'frozen' ? 0.25 : 0;
      return { ...l, day, state, energy: isLinkIntact(state) ? energy : 0 };
    });
  }, [size.h, ringCy, radius, wire, u, today, firstDay, chainDays, streak]);

  const frame = useMemo<ChainFrame | null>(() => {
    if (!size.h) return null;
    const sky = skyAt(quarter);
    const { tone, mode } = atmosphereAt(quarter);
    const body = mode === 'day' ? sky.sun : sky.moon;
    return {
      width: canvasW,
      height: size.h,
      dpr: PixelRatio.get(),
      cx: canvasW / 2,
      links,
      ring: { cy: ringCy, r: radius, w: wire, progress: shown.progress, status: shown.status },
      light: [((body?.x ?? 0.4) - 0.5) * 1.5, -0.9, 0.95],
      skyTop: rgb01(tone[0]),
      skyLow: rgb01(tone[2]),
      night: mode === 'night',
      a: rgb01('#19D3C5'),
      b: rgb01(t.accent),
    };
  }, [size.h, canvasW, links, ringCy, radius, wire, shown.progress, shown.status, quarter, t.accent]);

  const extra = pets.length - FISH_SLOTS;
  const inner = 33.2 * u;
  const aqua = useAquarium({ mood, pets, cx: ringW / 2, cy: ringW / 2, R: inner, active: !reduced && face === 'front' && size.h > 0 });

  return (
    <View style={styles.scene} onLayout={onLayout}>
      {frame ? (
        <>
          {ringFrame ? <RingFrame id={ringFrame.id} size={ringW * 1.32} style={{ position: 'absolute', left: left - ringW * 0.16, top: top - ringW * 0.16 }} /> : null}
          <Pressable
            onPress={() => {
              haptic.tap();
              onFlip();
            }}
            nativeID="zk-ring"
            accessibilityRole="button"
            accessibilityLabel={face === 'front' ? 'Halkayı çevir: güne özel görevler' : 'Halkayı çevir: günlük akış'}
            style={{ position: 'absolute', left, top, width: ringW, height: ringW }}>
            <Animated.View style={[styles.face, flip.style]} pointerEvents="none">
              {flip.shown === 'front' ? (
                <Orb u={u} r={inner} progress={front.progress} status={front.status} variant="front" active aqua={aqua} />
              ) : (
                <Orb u={u} r={inner} progress={back.progress} status={back.status} variant="back" active />
              )}
            </Animated.View>
          </Pressable>

          <View style={{ position: 'absolute', left: canvasLeft, top: 0, width: canvasW, height: size.h }} pointerEvents="none">
            <MetalCanvas frame={frame} still={reduced} />
          </View>

          <View style={[styles.flip, { left: size.w / 2 - 16, top: top + ringW - 22 }]} pointerEvents="none">
            <FlipIcon size={15} color={face === 'front' ? t.text : t.primary} />
          </View>
          {alerts > 0 ? (
            <View style={[styles.badge, { left: left + ringW - 44, top: top + 8 }]} pointerEvents="none" accessibilityLabel={`${alerts} yaklaşan alım`}>
              <CartIcon size={14} color={t.onAccent} />
              {face === 'back' ? <Text style={styles.badgeText}>{alerts}</Text> : null}
            </View>
          ) : null}

          {face === 'front' && flip.shown === 'front' ? (
            <View style={[styles.overlay, { left, top, width: ringW, height: ringW }]} pointerEvents="box-none">
              <AquaOverlay aqua={aqua} onPet={onPet} />
            </View>
          ) : null}
          {face === 'front' && extra > 0 ? (
            <Pressable
              onPress={() => {
                haptic.tap();
                onPet(pets[FISH_SLOTS].interest.id);
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`${extra} pet daha`}
              style={[styles.more, { left: left + ringW - 30, top: top + ringW - 40 }]}>
              <Text style={styles.moreText}>+{extra}</Text>
            </Pressable>
          ) : null}
          {face === 'front' ? <ChestSpot left={left - 8} top={top + ringW} /> : null}
          {face === 'front' ? <CompanionSpot left={Math.max(2, left - 4 * u)} top={top - 2 * u} size={17 * u} mood={mood ?? 'sad'} still={reduced} onPress={onMarket} /> : null}
          {face === 'front' ? <RepairSpot left={left} top={top} size={ringW} /> : null}

          {links.map((l) => (
            <Pressable
              key={l.day}
              accessibilityRole="button"
              accessibilityLabel={`${l.day} gününü incele`}
              onPress={() => {
                haptic.tap();
                onInspect(l.day);
              }}
              style={{ position: 'absolute', left: size.w / 2 - 34, top: l.cy - l.le - l.r * 0.5, width: 68, height: (l.le + l.r * 0.5) * 2 }}
            />
          ))}
        </>
      ) : null}
    </View>
  );
}

const D_WAVE = 12;

/** Cam küre: içte sıvı (yalnızca transform), üstte sabit cam yansımaları. Ön yüzde sıvı su dünyasının suyudur. */
function Orb({ u, r, progress, status, variant, active, aqua }: { u: number; r: number; progress: number; status: ChainStatus; variant: 'front' | 'back'; active: boolean; aqua?: Aquarium }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  const still = reduced || !active;
  const d = r * 2;
  const off = (RING_PX * u) / 2 - r;
  const [c0, c1, c2] = variant === 'back' ? ['#A5F3E8', t.primary, t.primaryDeep] : status === 'saved' ? WATER_SAVED : WATER_COLORS;
  const p = useSharedValue(progress);
  useEffect(() => {
    p.set(reduced ? progress : withTiming(progress, { duration: 750, easing: Easing.out(Easing.cubic) }));
  }, [progress, reduced, p]);
  // Arka yüzde sıvı ilerlemeyi gösterir (halka ızgarası birimiyle); ön yüzde su seviyesi su dünyasından gelir.
  const world = aqua?.world;
  const level = useAnimatedStyle(() =>
    world
      ? { transform: [{ translateY: d * (1 - world.get().level) - D_WAVE * 0.6 }] }
      : { transform: [{ translateY: (62 - Math.max(0, Math.min(1, p.get())) * 61) * u - off - D_WAVE * 0.6 }] },
  );
  const wave = useMemo(() => {
    const w = d;
    const line = (amp: number, phase: number) => {
      let s = `M0 ${d + 60} L0 ${D_WAVE}`;
      for (let x = 0; x <= w * 2; x += 4) s += ` L${x} ${(D_WAVE * 0.6 + amp * Math.sin((x / w) * Math.PI * 2 + phase)).toFixed(2)}`;
      return `${s} L${w * 2} ${d + 60} Z`;
    };
    return { front: line(3.2, 0), back: line(4.2, 2) };
  }, [d]);
  const slide = useMemo(() => ({ from: { transform: [{ translateX: 0 }] }, to: { transform: [{ translateX: -d }] } }), [d]);
  const loop = (s: number) => ({ animationName: slide, animationDuration: `${s}s`, animationIterationCount: 'infinite', animationTimingFunction: 'linear' }) as const;
  const id = `orb-${variant}`;

  return (
    <View
      style={{ width: RING_PX * u, height: RING_PX * u }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={variant === 'front' ? `Günün halkası${aqua?.creatures.length ? `, su perisi ${MOODS[aqua.mood]}` : ''}` : 'Güne özel görevler halkası'}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}>
      <View style={[styles.vessel, { left: off, top: off, width: d, height: d, borderRadius: r }]}>
        <Animated.View style={[styles.level, level]}>
          <Animated.View style={[styles.waveRow, { opacity: 0.5 }, !still && loop(13)]}>
            <Svg width={d * 2} height={d + 60}>
              <Path d={wave.back} fill={c2} />
            </Svg>
          </Animated.View>
          <Animated.View style={[styles.waveRow, !still && loop(8.5)]}>
            <Svg width={d * 2} height={d + 60}>
              <Defs>
                <LinearGradient id={`${id}-liq`} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={c0} stopOpacity={0.95} />
                  <Stop offset="0.1" stopColor={c1} stopOpacity={0.9} />
                  <Stop offset="1" stopColor={c2} stopOpacity={0.94} />
                </LinearGradient>
              </Defs>
              <Path d={wave.front} fill={`url(#${id}-liq)`} />
            </Svg>
          </Animated.View>
        </Animated.View>
      </View>

      {variant === 'front' && aqua ? (
        <View style={styles.stage} pointerEvents="none">
          <AquaStage aqua={aqua} still={still} />
        </View>
      ) : null}

      {/* Cam: kenar kırılması, üst ışık, alt yansıma */}
      <View style={{ position: 'absolute', left: off, top: off }} pointerEvents="none">
        <Svg width={d} height={d}>
          <Defs>
            <RadialGradient id={`${id}-edge`} cx="50%" cy="50%" r="50%">
              <Stop offset="0.72" stopColor="#FFFFFF" stopOpacity={0} />
              <Stop offset="0.93" stopColor="#FFFFFF" stopOpacity={0.16} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.5} />
            </RadialGradient>
            <LinearGradient id={`${id}-top`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.42} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Circle cx={r} cy={r} r={r} fill={`url(#${id}-edge)`} />
          <Ellipse cx={r * 0.92} cy={r * 0.25} rx={r * 0.52} ry={r * 0.15} fill={`url(#${id}-top)`} />
          <Ellipse cx={r * 1.42} cy={r * 1.62} rx={r * 0.2} ry={r * 0.07} fill="#FFFFFF" fillOpacity={0.28} transform={`rotate(-40 ${r * 1.42} ${r * 1.62})`} />
        </Svg>
      </View>
    </View>
  );
}

const MOODS: Record<CatMood, string> = { sad: 'üzgün', calm: 'sakin', happy: 'mutlu', joy: 'çok sevinçli' };
/** Su: yüzeyde açık turkuaz, dipte koyu mavi (saydam canlılar üstünde seçilsin). Kurtarılan gün gümüş. */
const WATER_COLORS = ['#B9F6F4', '#2FB6D3', '#0F5C93'] as const;
const WATER_SAVED = ['#FFFFFF', '#CFE2EE', '#8FB0C4'] as const;

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    scene: { flex: 1, overflow: 'hidden' },
    face: { ...StyleSheet.absoluteFill },
    vessel: {
      position: 'absolute',
      overflow: 'hidden',
      isolation: 'isolate', // Safari: canlanan çocuk yuvarlak köşeden taşmasın
      backgroundColor: t.mode === 'night' ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.26)',
    },
    level: { position: 'absolute', left: 0, right: 0, top: 0 },
    // Canlıların sıralaması (önden/arkadan geçiş) kendi katmanında kalır; cam yansıması hep üstte
    stage: { ...StyleSheet.absoluteFill, zIndex: 0, isolation: 'isolate' },
    overlay: { position: 'absolute', zIndex: 0, isolation: 'isolate' },
    waveRow: { position: 'absolute', left: 0, top: 0 },
    flip: {
      position: 'absolute',
      width: 32,
      height: 32,
      borderRadius: t.r.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.sheetBg,
      borderWidth: t.edge(1),
      borderColor: t.border,
    },
    badge: {
      position: 'absolute',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 8,
      height: 28,
      borderRadius: t.r.pill,
      backgroundColor: t.accent,
    },
    badgeText: { color: t.onAccent, fontWeight: '800', fontSize: 13 },
    more: {
      position: 'absolute',
      minWidth: 40,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: t.r.pill,
      backgroundColor: t.sheetBg,
      borderWidth: t.edge(1),
      borderColor: t.border,
    },
    moreText: { color: t.text, fontWeight: '800', fontSize: 14 },
  });
