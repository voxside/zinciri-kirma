// Ana sahne: günün büyük halkası, ona kenetlenip geriye uzanan geçmiş günler ve seri alevi.
// Halkaya dokununca ön/arka yüz çevrilir; geçmiş halkaya dokununca o günün kartı açılır.

import { memo, useMemo, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, Defs, G, RadialGradient, Stop } from 'react-native-svg';

import type { Theme, ThemeMode } from '@/constants/theme';
import { RingFrame } from '@/glass/wardrobe';
import { useFlip } from '@/hooks/use-flip';
import { useLoadout } from '@/hooks/use-market';
import { addDays } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { isLinkIntact } from '@/lib/chain';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { ChainDay, ChainStatus, TaskFace } from '@/types/models';
import { brokenPaths, fullPath, gapPoints, halfPath, layoutLinks, type Link, metalForStatus, MetalGradients, Wire } from './chain-metal';
import { ChainRing, RING_OUTER_R, RING_SIZE, RING_WIRE } from './chain-ring';
import { CartIcon, FlipIcon } from './icons';
import { RepairSpot } from './repair-spot';
import { fireLevel, StreakFire } from './streak-fire';

const HISTORY = 14;

export interface SceneProps {
  today: string;
  firstDay: string;
  chainDays: Record<string, ChainDay>;
  streak: number;
  face: TaskFace;
  onFlip: () => void;
  onInspect: (day: string) => void;
  front: { progress: number; status: ChainStatus };
  back: { progress: number; status: ChainStatus };
  /** Yaklaşan alım sayısı (arka yüzde rozet, ön yüzde nokta) */
  alerts: number;
}

interface StyledLink extends Link {
  state: ChainStatus | 'none';
  heat: number;
}

export function ChainScene({ today, firstDay, chainDays, streak, face, onFlip, onInspect, front, back, alerts }: SceneProps) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ w: width, h: height });
  };

  const flip = useFlip(face);
  const ringFrame = useLoadout().frame;

  // Geometri: kısa ekranda halka küçülür. Altta çerçeve ışığı ve onarım parıltısına yer kalır.
  const k = Math.min(1, Math.max(0.4, (size.h - 56) / (RING_SIZE + 16)));
  const cx = size.w / 2;
  const ringW = RING_SIZE * k;
  const ringCy = size.h - ringW / 2 - Math.max(12, ringW * 0.12);
  const ringLeft = cx - ringW / 2;
  const ringTop = ringCy - ringW / 2;
  const hook = ringCy - (RING_OUTER_R - RING_WIRE / 2) * k;

  const links = useMemo<StyledLink[]>(() => {
    if (!size.h) return [];
    const days = Array.from({ length: HISTORY }, (_, i) => addDays(today, -(i + 1)));
    let unbroken = true;
    return layoutLinks(days, cx, hook, k).map((l) => {
      const state: StyledLink['state'] = l.day < firstDay ? 'none' : (chainDays[l.day]?.status ?? 'none');
      unbroken = unbroken && isLinkIntact(state);
      return { ...l, state, heat: unbroken ? Math.min(1, 0.3 + fireLevel(streak) * 0.14) : 0 };
    });
  }, [size.h, cx, hook, k, today, firstDay, chainDays, streak]);

  const fireW = RING_SIZE * 0.84 * k;
  const fireBottom = size.h - ringCy + RING_OUTER_R * 0.2 * k;

  return (
    <View style={styles.scene} onLayout={onLayout}>
      {size.h > 0 ? (
        <>
          <View style={[styles.fire, { left: cx - fireW / 2, bottom: fireBottom, width: fireW }]} pointerEvents="none">
            <StreakFire streak={streak} width={fireW} maxHeight={Math.min(310 * k, ringCy)} mode={t.mode} />
          </View>
          <ChainLayer part="far" links={links} w={size.w} h={size.h} mode={t.mode} heatColor={t.accent} />
        </>
      ) : null}

      {size.h > 0 && ringFrame ? <RingFrame id={ringFrame.id} size={ringW * 1.32} style={{ position: 'absolute', left: ringLeft - ringW * 0.16, top: ringTop - ringW * 0.16 }} /> : null}
      {size.h > 0 ? (
        <Pressable
          onPress={() => {
            haptic.tap();
            onFlip();
          }}
          nativeID="zk-ring"
          accessibilityRole="button"
          accessibilityLabel={face === 'front' ? 'Halkayı çevir: güne özel görevler' : 'Halkayı çevir: günlük akış'}
          style={[styles.ringSlot, { left: cx - RING_SIZE / 2, top: ringCy - RING_SIZE / 2, transform: [{ scale: k }] }]}>
          <Animated.View style={[styles.face, flip.style]} pointerEvents="none">
            {flip.shown === 'front' ? (
              <ChainRing progress={front.progress} status={front.status} variant="front" active />
            ) : (
              <ChainRing progress={back.progress} status={back.status} variant="back" active />
            )}
          </Animated.View>

          {/* Bildirim katmanı: yaklaşan alımlar */}
          {alerts > 0 && face === 'back' ? (
            <View style={styles.badge} accessibilityLabel={`${alerts} yaklaşan alım`}>
              <CartIcon size={14} color={t.onAccent} />
              <Text style={styles.badgeText}>{alerts}</Text>
            </View>
          ) : null}
          {alerts > 0 && face === 'front' ? <View style={styles.dot} /> : null}

          <View style={styles.flipHint} pointerEvents="none">
            <FlipIcon size={14} color={face === 'front' ? t.textDim : t.primary} />
          </View>
        </Pressable>
      ) : null}

      {size.h > 0 ? <ChainLayer part="near" links={links} w={size.w} h={size.h} mode={t.mode} heatColor={t.accent} /> : null}
      {/* Kırık zincir: çatlak ve "Zinciri onar" (Cam ve Piksel sahnelerindekiyle aynı) */}
      {size.h > 0 && face === 'front' ? <RepairSpot left={ringLeft} top={ringTop} size={ringW} /> : null}

      {links.map((l) => (
        <Pressable
          key={l.day}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`${l.day} gününü incele`}
          onPress={() => {
            haptic.tap();
            onInspect(l.day);
          }}
          style={[
            styles.hit,
            { left: l.cx - Math.max(22, l.rx + l.w), top: l.cy - l.ry, width: Math.max(22, l.rx + l.w) * 2, height: Math.max(18, l.ry * 2 - l.w * 2) },
          ]}
        />
      ))}
    </View>
  );
}

/** Zincirin halkanın arkasında (far) ve önünde (near) kalan parçaları. Veri değişmedikçe yeniden çizilmez. */
const ChainLayer = memo(function ChainLayer({
  part,
  links,
  w,
  h,
  mode,
  heatColor,
}: {
  part: 'far' | 'near';
  links: StyledLink[];
  w: number;
  h: number;
  mode: ThemeMode;
  heatColor: string;
}) {
  const prefix = `link-${part}`;
  const wire = (l: StyledLink, d: string, key: string) => (
    <Wire
      key={key}
      d={d}
      width={l.w}
      metal={metalForStatus(l.state)}
      mode={mode}
      prefix={prefix}
      opacity={l.opacity * (l.state === 'none' ? 0.7 : 1)}
      heat={l.heat}
      heatColor={heatColor}
    />
  );
  // Uzaktaki halkalar önce çizilir.
  const back = [...links].reverse();

  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <MetalGradients prefix={prefix} />
        {part === 'near' ? (
          <RadialGradient id="ember" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFE2A8" stopOpacity={0.95} />
            <Stop offset="0.35" stopColor={heatColor} stopOpacity={0.8} />
            <Stop offset="1" stopColor={heatColor} stopOpacity={0} />
          </RadialGradient>
        ) : null}
      </Defs>
      {part === 'far'
        ? back.filter((l) => l.narrow && l.state !== 'broken').map((l) => wire(l, halfPath(l, 'far'), l.day))
        : [
            ...back.filter((l) => !l.narrow && l.state !== 'broken').map((l) => wire(l, fullPath(l), l.day)),
            ...back.filter((l) => l.narrow && l.state !== 'broken').map((l) => wire(l, halfPath(l, 'near', l === links[0]), l.day)),
            ...back
              .filter((l) => l.state === 'broken')
              .map((l) => (
                <G key={l.day}>
                  {/* Kopma yerinde kor: yeniden kaynayabilir */}
                  {gapPoints(l).map((p, i) => (
                    <Circle key={`e${i}`} cx={p.x} cy={p.y} r={l.w * 2} fill="url(#ember)" />
                  ))}
                  {brokenPaths(l).map((b, i) => (
                    <G key={i} transform={`rotate(${b.rotate} ${l.cx} ${l.cy})`}>
                      {wire(l, b.d, `${l.day}-${i}`)}
                    </G>
                  ))}
                </G>
              )),
          ]}
    </Svg>
  );
});

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    scene: { flex: 1, overflow: 'hidden' },
    fire: { position: 'absolute', height: 0 },
    ringSlot: { position: 'absolute', width: RING_SIZE, height: RING_SIZE },
    face: { ...StyleSheet.absoluteFill },
    hit: { position: 'absolute' },
    badge: {
      position: 'absolute',
      top: 18,
      right: 18,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 9,
      height: 28,
      borderRadius: 14,
      backgroundColor: t.accent,
      borderWidth: 2,
      borderColor: t.bg,
    },
    badgeText: { color: t.onAccent, fontWeight: '800', fontSize: 13 },
    dot: {
      position: 'absolute',
      top: 26,
      right: 26,
      width: 14,
      height: 14,
      borderRadius: 7,
      backgroundColor: t.accent,
      borderWidth: 2,
      borderColor: t.bg,
    },
    flipHint: { position: 'absolute', bottom: -8, left: RING_SIZE / 2 - 7 },
  });
