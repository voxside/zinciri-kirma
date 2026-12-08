// Ana sahne: üstten inen 2.5D zincir, ucunda cam fanus ve içinde su dünyası (ana karakter ve ilgi alanı canlıları).
// Zincir ve fanus birlikte hafifçe sarkaç gibi salınır. Fanusun suyu, camı ve canlıları günün saatine göre aynı ışığı
// alır (src/shared/ambient.ts): sabah sıcak, gündüz ferah, akşam turuncu, gece soğuk ay ışığı.
// Davranış: halkaya dokun (çevir), zincirdeki güne dokun (incele), canlıya dokun, sandığı aç.

import { useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import type { SceneProps } from '@/components/scene-types';
import { type Aquarium, AquaOverlay, AquaStage, FISH_SLOTS, useAquarium } from '@/components/aquarium';
import { CompanionSpot } from '@/components/companion-spot';
import { RepairSpot } from '@/components/repair-spot';
import { CartIcon, FlipIcon } from '@/components/icons';
import type { Theme } from '@/constants/theme';
import type { Pet } from '@/hooks/use-pets';
import { useFlip } from '@/hooks/use-flip';
import { useLoadout } from '@/hooks/use-market';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useAppNow } from '@/lib/app-time';
import { addDays } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { ChestSpot } from '@/pixel/chest-spot';
import { RING_PX } from '@/pixel/pixel-ring';
import { snap } from '@/pixel/pixel-sprite';
import { type Ambient, ambientAt, css } from '@/shared/ambient';
import type { CatMood } from '@/shared/game';
import { skyMinute } from '@/shared/sky';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { ChainStatus } from '@/types/models';
import { chainGeo, ChainGlow, type ChainLink, firePulse, SpriteChain } from './sprite-chain';
import { Bubbles, Caustics } from './water-fx';
import { RingFrame } from './wardrobe';

const HISTORY = 9;

interface Props extends SceneProps {
  /** null: zincir kırık, halkanın içi boş */
  mood: CatMood | null;
  pets: Pet[];
  onPet: (interestId: string) => void;
  onMarket: () => void;
}

/** Sarkaç: zincirin tepesinden, ±0,8° (fanus birkaç piksel yana gider) */
const SWAY = {
  '0%': { transform: [{ rotate: '-0.8deg' }] },
  '50%': { transform: [{ rotate: '0.8deg' }] },
  '100%': { transform: [{ rotate: '-0.8deg' }] },
} as const;

export function GlassScene({ today, firstDay, chainDays, face, onFlip, onInspect, front, back, alerts, mood, pets, onPet, onMarket }: Props) {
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
  const ringCy = top + ringW / 2;
  const cx = size.w / 2;
  const rimR = 36.4 * u;
  const rimW = 4.6 * u;
  const inner = 33.2 * u;
  // Zincirin takıldığı başlık ve en alttaki halkanın merkezi
  const linkW = 12.5 * u;
  const capH = 5 * u;
  const capTop = ringCy - rimR - rimW / 2 - capH + u;
  const attachY = capTop + chainGeo(linkW).ringR * 0.25;

  const shown = face === 'front' ? front : back;
  // Işık: dakikada bir güncellenir; elle seçilen gündüz/akşam teması da sayılır.
  const date = new Date(now);
  const minute = skyMinute(date.getHours() * 60 + date.getMinutes(), t.mode);
  const amb = useMemo(() => ambientAt(Math.floor(minute / 5) * 5), [minute]);

  // Zincir her zaman sahnenin üst kenarına kadar uzanır (uzun ekranda da kopuk kalmaz); en az HISTORY gün.
  const stride = chainGeo(linkW).stride;
  const count = stride > 0 ? Math.max(HISTORY, Math.ceil((attachY + stride) / stride) + 1) : HISTORY;
  const links = useMemo<ChainLink[]>(
    () =>
      Array.from({ length: count }, (_, i) => {
        const day = addDays(today, -(i + 1));
        return { day, state: day < firstDay ? 'none' : (chainDays[day]?.status ?? 'none') };
      }),
    [count, today, firstDay, chainDays],
  );

  // Görev bitince (ön yüz ilerlemesi artınca) zincirden altın nabız akar.
  const pulse = useSharedValue(-1);
  const lastProgress = useRef(front.progress);
  useEffect(() => {
    if (front.progress > lastProgress.current + 0.001 && !reduced) firePulse(pulse);
    lastProgress.current = front.progress;
  }, [front.progress, reduced, pulse]);

  const extra = pets.length - FISH_SLOTS;
  const aqua = useAquarium({ mood, pets, cx: ringW / 2, cy: ringW / 2, R: inner, active: !reduced && face === 'front' && size.h > 0 });
  const ready = size.h > 0;

  return (
    <View style={styles.scene} onLayout={onLayout}>
      {ready ? (
        <>
          {ringFrame ? <RingFrame id={ringFrame.id} size={ringW * 1.32} style={{ position: 'absolute', left: left - ringW * 0.16, top: top - ringW * 0.16 }} /> : null}
          {/* Zincir + fanus birlikte salınır; dokunma alanları da içeride (kaymazlar) */}
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { transformOrigin: `${cx}px 0px` },
              !reduced && { animationName: SWAY, animationDuration: '7.5s', animationIterationCount: 'infinite', animationTimingFunction: 'ease-in-out' },
            ]}
            pointerEvents="box-none">
            <SpriteChain cx={cx} attachY={attachY} linkW={linkW} links={links} onInspect={onInspect} />
            <Cap cx={cx} top={capTop} w={13 * u} h={capH} />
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
                  <Orb u={u} r={inner} progress={front.progress} status={front.status} variant="front" active aqua={aqua} amb={amb} />
                ) : (
                  <Orb u={u} r={inner} progress={back.progress} status={back.status} variant="back" active amb={amb} />
                )}
              </Animated.View>
              <Rim size={ringW} r={rimR} w={rimW} progress={shown.progress} status={shown.status} />
            </Pressable>
            <ChainGlow cx={cx} attachY={attachY} linkW={linkW} pulse={pulse} still={reduced} />

            <View style={[styles.flip, { left: cx - 16, top: top + ringW - 22 }]} pointerEvents="none">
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
            {face === 'front' ? <RepairSpot left={left} top={top} size={ringW} /> : null}
          </Animated.View>

          {face === 'front' ? <ChestSpot left={left - 8} top={top + ringW} /> : null}
          {face === 'front' ? <CompanionSpot left={Math.max(2, left - 4 * u)} top={top - 2 * u} size={17 * u} mood={mood ?? 'sad'} still={reduced} onPress={onMarket} /> : null}
        </>
      ) : null}
    </View>
  );
}

/** Zincirin fanusa takıldığı şampanya-titanyum başlık */
function Cap({ cx, top, w, h }: { cx: number; top: number; w: number; h: number }) {
  return (
    <View style={{ position: 'absolute', left: cx - w / 2, top, width: w, height: h }} pointerEvents="none">
      <Svg width={w} height={h}>
        <Defs>
          <LinearGradient id="zk-cap" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#B9B0A2" />
            <Stop offset="0.35" stopColor="#F6F1E7" />
            <Stop offset="0.7" stopColor="#D9D1C3" />
            <Stop offset="1" stopColor="#A49A8C" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} rx={h * 0.45} fill="url(#zk-cap)" />
        <Rect x={w * 0.12} y={h * 0.18} width={w * 0.76} height={h * 0.22} rx={h * 0.11} fill="#FFFFFF" fillOpacity={0.55} />
      </Svg>
    </View>
  );
}

/** Fanusun kenarı: yumuşak cam-metal halka ve günün ilerleme yayı (tam gün altın, kurtarılan gün gümüş). */
function Rim({ size, r, w, progress, status }: { size: number; r: number; w: number; progress: number; status: ChainStatus }) {
  const c = size / 2;
  const len = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  const full = status === 'full';
  const arc = full ? '#FBBF24' : status === 'saved' ? '#E3E9F0' : null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="zk-rim" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.95} />
            <Stop offset="0.45" stopColor="#D8D2C6" stopOpacity={0.85} />
            <Stop offset="1" stopColor="#9C9486" stopOpacity={0.9} />
          </LinearGradient>
          <LinearGradient id="zk-arc" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#2DD4BF" />
            <Stop offset="1" stopColor="#FF7A59" />
          </LinearGradient>
        </Defs>
        {full ? <Circle cx={c} cy={c} r={r} stroke="#FBBF24" strokeOpacity={0.35} strokeWidth={w * 2.4} fill="none" /> : null}
        <Circle cx={c} cy={c} r={r} stroke="url(#zk-rim)" strokeWidth={w} fill="none" />
        <Circle cx={c} cy={c} r={r - w * 0.28} stroke="#FFFFFF" strokeOpacity={0.5} strokeWidth={w * 0.18} fill="none" />
        {p > 0 ? (
          <Circle
            cx={c}
            cy={c}
            r={r}
            stroke={arc ?? 'url(#zk-arc)'}
            strokeWidth={w * 0.62}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${len * p} ${len}`}
            transform={`rotate(-90 ${c} ${c})`}
          />
        ) : null}
      </Svg>
    </View>
  );
}

const D_WAVE = 12;
const rgb = (c: readonly number[]) => `rgb(${c[0]},${c[1]},${c[2]})`;

/**
 * Cam küre: içte sıvı (dalgalı yüzey, kostik ışık, kabarcıklar), canlılar, saatin ışığı ve en üstte cam parlaması.
 * Ön yüzde sıvı su dünyasının suyudur; arka yüzde ilerlemeyi gösterir.
 */
function Orb({ u, r, progress, status, variant, active, aqua, amb }: { u: number; r: number; progress: number; status: ChainStatus; variant: 'front' | 'back'; active: boolean; aqua?: Aquarium; amb: Ambient }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  const still = reduced || !active;
  const d = r * 2;
  const off = (RING_PX * u) / 2 - r;
  const [c0, c1, c2] =
    variant === 'back' ? ['#A5F3E8', t.primary, t.primaryDeep] : status === 'saved' ? WATER_SAVED : [rgb(amb.water[0]), rgb(amb.water[1]), rgb(amb.water[2])];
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
    const crest = (amp: number, phase: number) => {
      let s = `M0 ${(D_WAVE * 0.6 + amp * Math.sin(phase)).toFixed(2)}`;
      for (let x = 4; x <= w * 2; x += 4) s += ` L${x} ${(D_WAVE * 0.6 + amp * Math.sin((x / w) * Math.PI * 2 + phase)).toFixed(2)}`;
      return s;
    };
    const body = (amp: number, phase: number) => `${crest(amp, phase)} L${w * 2} ${d + 60} L0 ${d + 60} Z`;
    return { front: body(3.2, 0), back: body(4.2, 2), line: crest(3.2, 0) };
  }, [d]);
  const slide = useMemo(() => ({ from: { transform: [{ translateX: 0 }] }, to: { transform: [{ translateX: -d }] } }), [d]);
  const loop = (s: number) => ({ animationName: slide, animationDuration: `${s}s`, animationIterationCount: 'infinite', animationTimingFunction: 'linear' }) as const;
  const id = `orb-${variant}`;
  const front = variant === 'front';

  return (
    <View
      style={{ width: RING_PX * u, height: RING_PX * u }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={front ? `Günün halkası${aqua?.creatures.length ? `, su perisi ${MOODS[aqua.mood]}` : ''}` : 'Güne özel görevler halkası'}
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
              {/* Su üst çizgisi: dalga tepesinde ince ışık */}
              <Path d={wave.line} stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={1.6} fill="none" />
            </Svg>
          </Animated.View>
          {front ? (
            <>
              <View style={{ position: 'absolute', left: 0, top: D_WAVE }}>
                <Caustics d={d} still={still} />
              </View>
              <Bubbles d={d} top={D_WAVE * 0.6} still={still} />
            </>
          ) : null}
        </Animated.View>
      </View>

      {front && aqua ? (
        <View style={styles.stage} pointerEvents="none">
          <AquaStage aqua={aqua} still={still} />
        </View>
      ) : null}

      {/* Saatin ışığı canlıların da üstüne düşer (gece ay ışığı, akşam turuncu) */}
      {front && amb.vessel[3] > 0 ? (
        <View style={[styles.shade, { left: off, top: off, width: d, height: d, borderRadius: r, backgroundColor: css(amb.vessel) }]} pointerEvents="none" />
      ) : null}

      {/* Ön cam: kenar kırılması, üst ışık, çapraz parlama, alt yansıma */}
      <View style={{ position: 'absolute', left: off, top: off, opacity: 0.55 + amb.glare * 0.45 }} pointerEvents="none">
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
            <LinearGradient id={`${id}-glare`} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
              <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0.22} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Circle cx={r} cy={r} r={r} fill={`url(#${id}-edge)`} />
          <Ellipse cx={r * 0.92} cy={r * 0.25} rx={r * 0.52} ry={r * 0.15} fill={`url(#${id}-top)`} />
          <Rect x={r * 0.18} y={-r * 0.2} width={r * 0.34} height={r * 2.4} fill={`url(#${id}-glare)`} transform={`rotate(28 ${r} ${r})`} />
          <Ellipse cx={r * 1.42} cy={r * 1.62} rx={r * 0.2} ry={r * 0.07} fill="#FFFFFF" fillOpacity={0.28} transform={`rotate(-40 ${r * 1.42} ${r * 1.62})`} />
        </Svg>
      </View>
    </View>
  );
}

const MOODS: Record<CatMood, string> = { sad: 'üzgün', calm: 'sakin', happy: 'mutlu', joy: 'çok sevinçli' };
/** Kurtarılan gün: gümüş su */
const WATER_SAVED = ['#FFFFFF', '#CFE2EE', '#8FB0C4'] as const;

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    scene: { flex: 1, overflow: 'hidden' },
    face: { ...StyleSheet.absoluteFill },
    vessel: {
      position: 'absolute',
      overflow: 'hidden',
      isolation: 'isolate', // Safari: canlanan çocuk yuvarlak köşeden taşmasın
      backgroundColor: t.mode === 'night' ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.24)',
    },
    shade: { position: 'absolute', overflow: 'hidden', mixBlendMode: 'multiply' },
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
    },
    moreText: { color: t.text, fontWeight: '800', fontSize: 14 },
  });
