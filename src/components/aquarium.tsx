// Su dünyası sahnesi: ana karakter ortada ve büyük, ilgi alanı canlıları çevresinde serbestçe yüzer (bazen önünden,
// bazen arkasından geçer). 23:00'te uyurlar (z z z), 08:00'de uyanıp her biri "Günaydın" der; balona dokununca yavaşça
// kaybolur, ertesi sabah yeniden gelir. Zincir tehlikedeyken su çekilir, hepsi tabanda bitkin yatar; görev bitince su
// dolar, yeniden yüzerler.
//
// Kurallar ve hareket hesabı: src/shared/aquarium.ts. Her karede tek bir hesap (stepWorld) bütün canlıların yerini
// bulur; çizim (halkanın içinde) ve dokunma katmanı (halkanın üstünde) aynı değerleri okur, birbirinden kaymaz.
// Yalnızca transform ve opacity canlanır. Hareket azaltıldıysa canlılar yerlerinde durur.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, type FrameInfo, type SharedValue, useAnimatedStyle, useFrameCallback, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import type { Theme } from '@/constants/theme';
import { SeaCreature } from '@/glass/sea-art';
import { Halo, KorArt } from '@/glass/wardrobe';
import { useToday } from '@/hooks/use-day';
import { useLoadout } from '@/hooks/use-market';
import type { Pet } from '@/hooks/use-pets';
import { useAppNow } from '@/lib/app-time';
import { dayKey } from '@/lib/date';
import { dismissGreeting, useGreetings } from '@/lib/greetings';
import { haptic } from '@/lib/haptics';
import {
  type Behavior,
  emptyWorld,
  fishBehavior,
  greetingDue,
  mainBehavior,
  sleepWindow,
  OFF_TAG_SPEC,
  OFF_TARGET,
  SLOTS,
  stepWorld,
  swimTarget,
  type TagSpec,
  waterLevel,
  type World,
  type WorldInput,
} from '@/shared/aquarium';
import { type CatMood, chainAtRisk } from '@/shared/game';
import { MOOD_LABEL } from '@/shared/pets';
import { usePrefs } from '@/store/settings-store';
import { useStyles } from '@/theme/theme-context';

/** Halkada yüzen ilgi alanı canlısı sayısı */
export const FISH_SLOTS = SLOTS - 1;

/** "Günaydın" balonunun boyu (genişlik sabit: yerleşim hesabı balonları buna göre ayırır) */
const BUBBLE = { main: { w: 108, h: 30, font: 13, sun: 13, pad: 10 }, fish: { w: 76, h: 20, font: 9.5, sun: 9, pad: 6 } } as const;
/** Balonun alt kenarı canlının merkezinden bu kadar yukarıda (çizim boyunun oranı + piksel) */
const liftFor = (size: number) => size * 0.46 + 7;

export interface Creature {
  key: string;
  /** 0: ana karakter, 1–4: canlılar */
  slot: number;
  pet: Pet | null;
  behavior: Behavior;
  greet: boolean;
}

export interface Aquarium {
  world: SharedValue<World>;
  creatures: Creature[];
  mood: CatMood;
  /** Çizim boyları (piksel) */
  main: number;
  fish: number;
  today: string;
}

interface Options {
  /** null: zincir kırık, hazne boş */
  mood: CatMood | null;
  pets: Pet[];
  /** Haznenin merkezi ve yarıçapı (halka kutusunda, piksel) */
  cx: number;
  cy: number;
  R: number;
  /** Ön yüz görünüyor ve hareket açık */
  active: boolean;
}

export function useAquarium({ mood, pets, cx, cy, R, active }: Options): Aquarium {
  const { progress } = useToday();
  const date = new Date(useAppNow());
  const hour = date.getHours();
  // Uyku ve Günaydın kullanıcının seçtiği saatlere bağlı (dakikası da sayılır).
  const clock = hour + date.getMinutes() / 60;
  const { sleepTime, wakeTime } = usePrefs();
  const win = useMemo(() => sleepWindow(sleepTime, wakeTime), [sleepTime, wakeTime]);
  const today = dayKey(date);
  const hasTasks = progress.targetPoints > 0;
  const risk = chainAtRisk(progress.displayProgress, hasTasks, hour);
  const level = waterLevel(progress.displayProgress, hasTasks, risk);
  const seen = useGreetings((s) => s.seen);
  const ready = useGreetings((s) => s.ready);

  const creatures = useMemo<Creature[]>(() => {
    if (!mood) return [];
    const list: Omit<Creature, 'greet'>[] = [{ key: 'main', slot: 0, pet: null, behavior: mainBehavior(mood, clock, risk, win) }];
    pets.slice(0, FISH_SLOTS).forEach((pet, i) => list.push({ key: pet.interest.id, slot: i + 1, pet, behavior: fishBehavior(pet.mood, clock, risk, win) }));
    return list.map((c) => ({ ...c, greet: ready && greetingDue(c.key, c.behavior, clock, today, seen, win) }));
  }, [mood, pets, clock, risk, today, seen, ready, win]);

  const main = R;
  const fish = R * 0.5;
  const input = useMemo<WorldInput>(() => {
    const targets = Array.from({ length: SLOTS }, (_, i) => {
      const c = creatures.find((x) => x.slot === i);
      return c ? swimTarget(c.key, i, c.behavior) : OFF_TARGET;
    });
    const tags = Array.from({ length: SLOTS }, (_, i): TagSpec => {
      const c = creatures.find((x) => x.slot === i);
      if (!c?.greet) return OFF_TAG_SPEC;
      const b = c.pet ? BUBBLE.fish : BUBBLE.main;
      return { on: true, w: b.w, h: b.h, lift: liftFor(c.pet ? fish : main) };
    });
    return { targets, geo: { cx, cy, R, main, fish }, level, tags };
  }, [creatures, cx, cy, R, main, fish, level]);

  const [first] = useState(() => stepWorld(emptyWorld(input.level), input, 0, true));
  const world = useSharedValue(first);
  const feed = useSharedValue(input);
  useEffect(() => {
    feed.set(input);
    // Kare döngüsü durmuşken (hareket azaltma, arka yüz) yeni duruma hemen oturur
    if (!active) world.set(stepWorld(world.get(), input, 0, true));
  }, [input, active, feed, world]);

  const tick = useCallback(
    (f: FrameInfo) => {
      'worklet';
      const dt = Math.min(0.05, (f.timeSincePreviousFrame ?? 16) / 1000);
      world.set(stepWorld(world.get(), feed.get(), dt));
    },
    [world, feed],
  );
  const frame = useFrameCallback(tick, false);
  useEffect(() => {
    frame.setActive(active);
  }, [active, frame]);

  return { world, creatures, mood: mood ?? 'calm', main, fish, today };
}

// ── Halkanın içi: çizimler ──────────────────────────────────────────────────

const glow = { '0%': { opacity: 0.65 }, '50%': { opacity: 1 }, '100%': { opacity: 0.65 } } as const;

function usePose(world: SharedValue<World>, slot: number, size: number) {
  return useAnimatedStyle(() => {
    const p = world.get().poses[slot];
    return {
      zIndex: p.z,
      transform: [{ translateX: p.x - size / 2 }, { translateY: p.y - size / 2 }, { rotate: `${p.rot}deg` }, { scaleX: p.sx }, { scaleY: p.sy }],
    };
  });
}

/** Yalnızca konumu izler (dönmez, çevrilmez): balon, z z z, dokunma alanı. */
function useFollow(world: SharedValue<World>, slot: number, dx: number, dy: number) {
  return useAnimatedStyle(() => {
    const p = world.get().poses[slot];
    return { transform: [{ translateX: p.x + dx }, { translateY: p.y + dy }] };
  });
}

function MainSwimmer({ aqua, c, still }: { aqua: Aquarium; c: Creature; still: boolean }) {
  const size = aqua.main;
  const pose = usePose(aqua.world, 0, size);
  const shine = useLoadout().glow;
  return (
    <Animated.View style={[styles.abs, { width: size, height: size }, pose]} pointerEvents="none">
      {shine ? (
        <Animated.View
          style={[
            { position: 'absolute', left: -size * 0.2, top: -size * 0.22 },
            !still && { animationName: glow, animationDuration: '4s', animationIterationCount: 'infinite', animationTimingFunction: 'ease-in-out' },
          ]}>
          <Halo size={size * 1.4} />
        </Animated.View>
      ) : null}
      <View nativeID="zk-kor">
        <KorArt mood={aqua.mood} face={c.behavior.face} size={size} still={still} />
      </View>
    </Animated.View>
  );
}

function FishSwimmer({ aqua, c, still }: { aqua: Aquarium; c: Creature; still: boolean }) {
  const size = aqua.fish;
  const pose = usePose(aqua.world, c.slot, size);
  const pet = c.pet as Pet;
  return (
    <Animated.View style={[styles.abs, { width: size, height: size }, pose]} pointerEvents="none">
      <View nativeID={`zk-pet-${c.slot - 1}`}>
        <SeaCreature kind={pet.kind} mood={pet.mood} face={c.behavior.face} size={size} still={still} />
      </View>
    </Animated.View>
  );
}

/** Uyuyan canlının başından süzülen "z z z" */
function Snore({ aqua, c, still }: { aqua: Aquarium; c: Creature; still: boolean }) {
  const size = c.pet ? aqua.fish : aqua.main;
  const fs = Math.max(8, size * (c.pet ? 0.3 : 0.2));
  const follow = useFollow(aqua.world, c.slot, size * 0.16, -size * 0.58);
  const rise = useMemo(
    () => ({
      '0%': { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.6 }] },
      '20%': { opacity: 1 },
      '75%': { opacity: 0.9 },
      '100%': { opacity: 0, transform: [{ translateX: fs * 1.4 }, { translateY: -fs * 2.2 }, { scale: 1.15 }] },
    }),
    [fs],
  );
  return (
    <Animated.View style={[styles.abs, { zIndex: 5 }, follow]} pointerEvents="none" accessible={false}>
      {[0, 1, 2].map((i) => (
        <Animated.Text
          key={i}
          style={[
            styles.z,
            { fontSize: fs * (0.75 + i * 0.18) },
            still
              ? { transform: [{ translateX: i * fs * 0.55 }, { translateY: -i * fs * 0.7 }] }
              : {
                  animationName: rise,
                  animationDuration: '2.7s',
                  animationDelay: `${i * 0.9}s`,
                  animationIterationCount: 'infinite',
                  animationTimingFunction: 'ease-out',
                  animationFillMode: 'both',
                },
          ]}>
          z
        </Animated.Text>
      ))}
    </Animated.View>
  );
}

/** Halkanın ön yüzünde, su ve camın arasında: ana karakter ve canlılar. */
export function AquaStage({ aqua, still }: { aqua: Aquarium; still: boolean }) {
  return (
    <>
      {aqua.creatures.map((c) =>
        c.pet ? <FishSwimmer key={c.key} aqua={aqua} c={c} still={still} /> : <MainSwimmer key="main" aqua={aqua} c={c} still={still} />,
      )}
      {aqua.creatures.map((c) => (c.behavior.face === 'sleep' ? <Snore key={`z-${c.key}`} aqua={aqua} c={c} still={still} /> : null))}
    </>
  );
}

// ── Halkanın üstü: dokunma ve "Günaydın" ────────────────────────────────────

function FishTap({ aqua, c, onPet }: { aqua: Aquarium; c: Creature; onPet: (id: string) => void }) {
  const size = aqua.fish * 0.9;
  const follow = useFollow(aqua.world, c.slot, -size / 2, -size / 2);
  const pet = c.pet as Pet;
  const ui = useStyles(makeUi);
  return (
    <Animated.View style={[styles.abs, { width: size, height: size }, follow]} pointerEvents="box-none">
      <Pressable
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={`${pet.label}, ${pet.interest.name}: ${c.behavior.face === 'sleep' ? 'Uyuyor' : MOOD_LABEL[pet.mood]}`}
        onPress={() => {
          haptic.tap();
          onPet(pet.interest.id);
        }}
        style={StyleSheet.absoluteFill}
      />
      {pet.help && c.behavior.mode === 'swim' && !c.greet ? (
        <View style={[ui.alert, { left: size * 0.5 - 7, top: -10 }]} pointerEvents="none">
          <Text style={ui.alertText}>!</Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

function Sun({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Path d="M10 1.5 V4 M10 16 V18.5 M1.5 10 H4 M16 10 H18.5 M4 4 L5.8 5.8 M14.2 14.2 L16 16 M4 16 L5.8 14.2 M14.2 5.8 L16 4" stroke="#FFA928" strokeWidth={2} strokeLinecap="round" />
      <Circle cx={10} cy={10} r={4.6} fill="#FFC93D" />
    </Svg>
  );
}

function Greeting({ aqua, c, order }: { aqua: Aquarium; c: Creature; order: number }) {
  const b = c.pet ? BUBBLE.fish : BUBBLE.main;
  const ui = useStyles(makeUi);
  // Yer: dünya hesabındaki balon konumu (diğer balonlardan itilmiş). Kuyruk canlıyı gösterir.
  const place = useAnimatedStyle(() => {
    const g = aqua.world.get().tags[c.slot];
    return { transform: [{ translateX: g ? g.x : 0 }, { translateY: g ? g.y : 0 }] };
  });
  const aim = useAnimatedStyle(() => {
    const w = aqua.world.get();
    const g = w.tags[c.slot];
    const p = w.poses[c.slot];
    const ax = g && p ? Math.min(b.w - 14, Math.max(14, p.x - g.x)) : b.w / 2;
    return { transform: [{ translateX: ax - 4.5 }, { rotate: '45deg' }] };
  });
  const shown = useSharedValue(0);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    shown.set(withDelay(300 + order * 380, withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) })));
  }, [shown, order]);
  const look = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ scale: 0.82 + 0.18 * shown.get() }] }));
  const close = () => {
    if (leaving) return;
    setLeaving(true);
    haptic.tap();
    shown.set(withTiming(0, { duration: 1300, easing: Easing.inOut(Easing.quad) }));
    setTimeout(() => dismissGreeting(aqua.today, c.key), 1350);
  };
  const who = c.pet ? `${c.pet.label}, ${c.pet.interest.name}` : 'Ana karakter';
  return (
    <Animated.View style={[styles.abs, { width: b.w, zIndex: c.pet ? 6 : 7 }, place]} pointerEvents="box-none">
      <Animated.View style={[{ transformOrigin: 'bottom' }, look]} pointerEvents="box-none">
        <Pressable onPress={close} disabled={leaving} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${who}: Günaydın. Kapatmak için dokun.`} style={ui.bubbleWrap}>
          <View style={[ui.bubble, { width: b.w, height: b.h, paddingHorizontal: b.pad }]}>
            <Sun size={b.sun} />
            <Text style={[ui.hello, { fontSize: b.font }]} numberOfLines={1}>
              Günaydın
            </Text>
          </View>
          <Animated.View style={[ui.tail, { top: b.h - 5 }, aim]} />
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

/** Halkanın üstünde (metal ve camın üzerinde): canlıya dokunma alanları ve "Günaydın" balonları. */
export function AquaOverlay({ aqua, onPet }: { aqua: Aquarium; onPet: (id: string) => void }) {
  const greeting = aqua.creatures.filter((c) => c.greet);
  return (
    <>
      {aqua.creatures.map((c) => (c.pet ? <FishTap key={`t-${c.key}`} aqua={aqua} c={c} onPet={onPet} /> : null))}
      {greeting.map((c, i) => (
        <Greeting key={`g-${c.key}`} aqua={aqua} c={c} order={i} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0, top: 0 },
  z: {
    position: 'absolute',
    left: 0,
    top: 0,
    color: '#EAF8FF',
    fontWeight: '900',
    fontStyle: 'italic',
    textShadowColor: 'rgba(10,50,90,0.55)',
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 1 },
  },
});

// Balon ve uyarı: köşe, kenar ve gölge temadan (piksel görünümde keskin)
const makeUi = (t: Theme) =>
  StyleSheet.create({
    alert: {
      position: 'absolute',
      width: 14,
      height: 14,
      borderRadius: t.r.pill,
      backgroundColor: t.danger,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: t.edge(1),
      borderColor: '#FFFFFF',
    },
    alertText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900', lineHeight: 12 },
    bubbleWrap: { alignSelf: 'flex-start' },
    bubble: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      borderRadius: t.r.pill,
      backgroundColor: 'rgba(255,255,255,0.95)',
      borderWidth: t.edge(1),
      borderColor: 'rgba(14,90,107,0.16)',
      ...t.step(2),
    },
    hello: { color: '#0E5A6B', fontWeight: '800', letterSpacing: 0.2, ...(t.type.label.fontFamily ? { fontFamily: t.type.label.fontFamily } : null) },
    tail: {
      position: 'absolute',
      left: 0,
      width: 9,
      height: 9,
      backgroundColor: 'rgba(255,255,255,0.95)',
      borderRightWidth: t.edge(1),
      borderBottomWidth: t.edge(1),
      borderColor: 'rgba(14,90,107,0.16)',
    },
  });
