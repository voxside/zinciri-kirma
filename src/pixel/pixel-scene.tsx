// Piksel ana sahne: zincir, alev, hazne. Çevir, geçmiş güne dokun; petlere de dokunulur. Cam çizilemeyen cihazda da bu sahne açılır.

import { memo, useMemo, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { metalForStatus, metalOf } from '@/components/chain-metal';
import type { SceneProps } from '@/components/scene-types';
import { CompanionSpot } from '@/components/companion-spot';
import { RepairSpot } from '@/components/repair-spot';
import { CartIcon, FlipIcon } from '@/components/icons';
import { FIRE_LEVELS, fireLevel } from '@/components/streak-fire';
import type { Theme } from '@/constants/theme';
import type { Pet } from '@/hooks/use-pets';
import { useFlip } from '@/hooks/use-flip';
import { useLoadout } from '@/hooks/use-market';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { addDays } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import type { CatMood } from '@/shared/game';
import { MOOD_LABEL } from '@/shared/pets';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { ChainStatus } from '@/types/models';
import { Grid } from './grid';
import { RingFrame } from '@/glass/wardrobe';
import { ChestSpot } from './chest-spot';
import { PET_SLOTS, petSpot, PixelRing, RING_PX, RING_WIRE_PX, Sway } from './pixel-ring';
import { PixelSprite, snap } from './pixel-sprite';
import { PET_SIZE, flameGrid } from './sprites';

const HISTORY = 14;

interface Props extends SceneProps {
  /** null: zincir kırık, halkanın içi boş */
  mood: CatMood | null;
  pets: Pet[];
  onPet: (interestId: string) => void;
  onMarket: () => void;
}

interface PxLink {
  day: string;
  state: ChainStatus | 'none';
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  t: number;
  narrow: boolean;
}

export function PixelScene({ today, firstDay, chainDays, streak, face, onFlip, onInspect, front, back, alerts, mood, pets, onPet, onMarket }: Props) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (Math.abs(s.w - width) < 2 && Math.abs(s.h - height) < 2 ? s : { w: width, h: height }));
  };

  const flip = useFlip(face);
  const ringFrame = useLoadout().frame;

  // Piksel boyu: kısa ekranda küçülür; her zaman cihazın tam pikseli.
  const u = snap(Math.min(3, Math.max(1.4, (size.h - 60) / (RING_PX + 6)), Math.max(1.4, (size.w - 16) / RING_PX)));
  const ringW = RING_PX * u;
  const left = snap((size.w - ringW) / 2);
  // Altta boşluk: çerçeve ışığı ve onarım parıltısı halkanın dışına taşar, sahne kenarında düz kesilmesin.
  const top = snap(size.h - ringW - Math.max(14, ringW * 0.12));
  const scene = { w: 40, h: Math.max(1, Math.floor(top / u)) };

  // Zincir: büyük halkanın tepesinden yukarı; ızgara birimiyle.
  const links = useMemo<PxLink[]>(() => {
    const out: PxLink[] = [];
    let hook = scene.h + RING_WIRE_PX;
    for (let i = 0; i < HISTORY; i++) {
      const f = 0.9 ** i;
      const narrow = i % 2 === 0;
      const ry = Math.max(5, Math.round(14 * f));
      const rx = Math.max(narrow ? 2.5 : 4, Math.round((narrow ? 6 : 11) * f));
      const wire = Math.max(2, Math.round(4 * f));
      const cy = hook - ry + wire - 1;
      if (cy - ry < 1) break;
      const day = addDays(today, -(i + 1));
      out.push({ day, state: day < firstDay ? 'none' : (chainDays[day]?.status ?? 'none'), cx: 20, cy, rx, ry, t: wire, narrow });
      hook = cy - ry + wire * 2;
    }
    return out;
  }, [scene.h, today, firstDay, chainDays]);

  const lv = fireLevel(streak);
  const flame = useMemo(() => {
    if (!lv) return null;
    const h = Math.max(8, Math.min(scene.h - 2, Math.round(18 + lv * 8)));
    const colors = FIRE_LEVELS[lv].colors;
    return { h, a: flameGrid(62, h, 0, colors) };
  }, [lv, scene.h]);

  const extra = pets.length - PET_SLOTS;

  return (
    <View style={styles.scene} onLayout={onLayout}>
      {size.h > 0 ? (
        <>
          {ringFrame ? <RingFrame id={ringFrame.id} size={ringW * 1.32} style={{ position: 'absolute', left: left - ringW * 0.16, top: top - ringW * 0.16 }} /> : null}
          {flame ? (
            <View
              style={{ position: 'absolute', left: left + ((RING_PX - 62) / 2) * u, top: top - (flame.h - 17) * u, opacity: t.mode === 'night' ? 0.95 : 0.85 }}
              pointerEvents="none">
              <Sway grid={flame.a} size={u} still={reduced} />
            </View>
          ) : null}
          <View style={{ position: 'absolute', left: left + (RING_PX / 2 - 20) * u - u / 2, top: top - scene.h * u }} pointerEvents="none">
            <ChainPixels part="far" links={links} h={scene.h + 12} u={u} />
          </View>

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
                <PixelRing u={u} progress={front.progress} status={front.status} variant="front" active mood={mood ?? undefined} pets={pets} />
              ) : (
                <PixelRing u={u} progress={back.progress} status={back.status} variant="back" active />
              )}
            </Animated.View>
            {alerts > 0 && face === 'back' ? (
              <View style={styles.badge} accessibilityLabel={`${alerts} yaklaşan alım`}>
                <CartIcon size={14} color={t.onAccent} />
                <Text style={styles.badgeText}>{alerts}</Text>
              </View>
            ) : null}
            {alerts > 0 && face === 'front' ? <View style={styles.dot} /> : null}
            <View style={styles.flip} pointerEvents="none">
              <View style={t.scenery && styles.flipChip}>
              <FlipIcon size={14} color={face === 'front' ? t.textDim : t.primary} />
              </View>
            </View>
          </Pressable>

          <View style={{ position: 'absolute', left: left + (RING_PX / 2 - 20) * u - u / 2, top: top - scene.h * u }} pointerEvents="none">
            <ChainPixels part="near" links={links} h={scene.h + 12} u={u} />
          </View>

          {/* Petlerin dokunma alanları (çevirme düğmesinin içine düğme koymamak için üstte) */}
          {face === 'front'
            ? pets.slice(0, PET_SLOTS).map((pet, i) => {
                const spot = petSpot(i, front.progress);
                return (
                  <Pressable
                    key={pet.interest.id}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={`${pet.label}, ${pet.interest.name}: ${MOOD_LABEL[pet.mood]}`}
                    onPress={() => {
                      haptic.tap();
                      onPet(pet.interest.id);
                    }}
                    style={({ focused }: { pressed: boolean; focused?: boolean }) => [
                      { position: 'absolute', left: left + spot.x * u, top: top + spot.y * u, width: PET_SIZE * u, height: PET_SIZE * u },
                      focused && { borderWidth: t.edge(2), borderColor: t.primary },
                    ]}
                  />
                );
              })
            : null}
          {face === 'front' && extra > 0 ? (
            <Pressable
              onPress={() => {
                haptic.tap();
                onPet(pets[PET_SLOTS].interest.id);
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`${extra} pet daha`}
              style={[styles.more, { left: left + ringW - 44, top: top + ringW - 40 }]}>
              <Text style={styles.moreText}>+{extra}</Text>
            </Pressable>
          ) : null}

          {face === 'front' ? <ChestSpot left={left} top={top + ringW} /> : null}
          {face === 'front' ? <CompanionSpot left={Math.max(2, left - 4 * u)} top={top - 2 * u} size={17 * u} mood={mood ?? 'sad'} still={reduced} onPress={onMarket} /> : null}
          {face === 'front' ? <RepairSpot left={left} top={top} size={ringW} /> : null}

          {links.map((l) => (
            <Pressable
              key={l.day}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={`${l.day} gününü incele`}
              onPress={() => {
                haptic.tap();
                onInspect(l.day);
              }}
              style={{
                position: 'absolute',
                left: size.w / 2 - Math.max(24, l.rx * u),
                top: top + (l.cy - l.ry - scene.h) * u + l.t * u,
                width: Math.max(24, l.rx * u) * 2,
                height: Math.max(16, (l.ry * 2 - l.t * 2) * u),
              }}
            />
          ))}
        </>
      ) : null}
    </View>
  );
}

/** Zincirin halkanın arkasındaki ve önündeki parçası; veri değişmedikçe yeniden çizilmez. */
const ChainPixels = memo(function ChainPixels({ part, links, h, u }: { part: 'far' | 'near'; links: PxLink[]; h: number; u: number }) {
  const t = useTheme();
  const grid = useMemo(() => {
    const g = new Grid(41, h);
    const draw = (l: PxLink, side: 'far' | 'near' | 'all') => {
      const m = metalOf(t, metalForStatus(l.state));
      const broken = l.state === 'broken';
      g.ring(l.cx, l.cy, l.rx + 0.4, l.ry + 0.4, l.t, (dx, dy, edge) => {
        if (side === 'far' && dx > 0) return undefined;
        if (side === 'near' && dx <= 0) return undefined;
        // Kopuk halka: sol üst ve sağ alt açık, uçları kor rengi
        if (broken) {
          const cut = dx > 0 ? dy - l.ry * 0.35 : dy + l.ry * 0.35;
          if (Math.abs(cut) < 1.5) return undefined;
          if (Math.abs(cut) < 2.6) return t.accent;
        }
        if (edge) return m.edge;
        const v = -(dx / l.rx + dy / l.ry);
        return v > 0.7 ? m.stops[2] : v > -0.2 ? m.stops[1] : m.stops[3];
      });
    };
    const back = [...links].reverse();
    if (part === 'far') for (const l of back.filter((x) => x.narrow)) draw(l, 'far');
    else {
      for (const l of back.filter((x) => !x.narrow)) draw(l, 'all');
      for (const l of back.filter((x) => x.narrow)) draw(l, 'near');
    }
    return g;
  }, [part, links, h, t]);
  return <PixelSprite grid={grid} size={u} />;
});

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    scene: { flex: 1, overflow: 'hidden' },
    face: { ...StyleSheet.absoluteFill },
    badge: {
      position: 'absolute',
      top: 14,
      right: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 8,
      height: 28,
      backgroundColor: t.accent,
      borderWidth: t.edge(2),
      borderColor: t.bg,
    },
    badgeText: { color: t.onAccent, fontWeight: '800', fontSize: 14 },
    dot: { position: 'absolute', top: 26, right: 26, width: 14, height: 14, backgroundColor: t.accent, borderWidth: t.edge(2), borderColor: t.bg },
    flip: { position: 'absolute', bottom: -13, left: 0, right: 0, alignItems: 'center' },
    flipChip: { padding: 3, backgroundColor: t.surface, borderWidth: t.edge(2), borderColor: t.border },
    more: { position: 'absolute', minWidth: 36, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: t.edge(2), borderColor: t.border },
    moreText: { color: t.text, fontWeight: '800', fontSize: 14 },
  });
