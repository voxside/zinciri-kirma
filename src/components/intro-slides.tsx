// Tanıtım: kaydırmalı 4 ekran — zincir · ilgi alanı petleri · Claude sabah brifingi · Siri/Jarvis sesli uyanma. Hesap
// oluşturma sayfasının başında (bu cihazda ilk açılışta) ve Ayarlar → "Tanıtımı Tekrar Gör" ile açılır. Parmakla
// kaydırılır; masaüstünde fareyle sürüklenir ya da ok tuşlarıyla geçilir. Alttaki noktalar hangi ekranda olunduğunu
// gösterir; son ekrandan (ya da "Atla"dan) doğrudan hesap oluşturma / giriş ekranına geçilir.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, type NativeScrollEvent, type NativeSyntheticEvent, Platform, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { Sprite } from '@/glass/sea-art';
import type { SpriteId } from '@/glass/sprites';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { haptic } from '@/lib/haptics';
import { mouseDrag, scrollNode } from '@/lib/mouse-drag';
import { markWelcomeSeen, useWelcome } from '@/store/welcome-store';
import { NightThemeProvider, useStyles } from '@/theme/theme-context';
import { ChainMeter } from './chain-meter';
import { LinkButton, PillButton } from './onboard-ui';

const SLIDES = [
  {
    key: 'chain',
    color: '#FF7A59',
    lead: 'Zinciri',
    rest: ' kırma',
    text: 'Her gün görevlerini bitir, zincirine yeni bir halka eklensin. Zincir uzadıkça seviyen yükselir, fanusun canlanır.',
  },
  {
    key: 'pets',
    color: '#2DD4BF',
    lead: 'İlgi alanların',
    rest: ' fanusa dalar',
    text: 'Eklediğin her ilgi alanı fanusa yeni bir su altı dostu olarak katılır. Onları mutlu tutmanın yolu zinciri sürdürmek.',
  },
  {
    key: 'claude',
    color: '#A78BFA',
    lead: 'Claude',
    rest: ' içinde',
    text: 'Uygulamada yerleşik Claude AI var. Kolayca bağla; her sabah gününü özetleyen kişisel brifingin hazır olsun.',
  },
  {
    key: 'siri',
    color: '#FBBF24',
    lead: 'Alarmı kapat,',
    rest: ' Jarvis konuşsun',
    text: 'Siri’yi (iPhone Kestirmeler) bağla. Sabah alarmını kapattığın an telefon günaydın der; brifingini ve bugünkü halkanın görevlerini sesli okur.',
  },
] as const;
type SlideKey = (typeof SLIDES)[number]['key'];
const LAST = SLIDES.length - 1;
const clamp = (i: number) => Math.max(0, Math.min(LAST, i));

export function IntroSlides({ mode, onDone, onSignup, onSignin }: { mode: 'auth' | 'replay'; onDone: () => void; onSignup?: () => void; onSignin?: () => void }) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const ref = useRef<ScrollViewInstance>(null);
  const [w, setW] = useState(0);
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];

  const go = useCallback(
    (i: number) => {
      const n = clamp(i);
      ref.current?.scrollTo({ x: n * w, animated: true });
      setIndex(n);
    },
    [w],
  );
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!w) return;
    const i = clamp(Math.round(e.nativeEvent.contentOffset.x / w));
    if (i !== index) setIndex(i);
  };

  // Masaüstü: fareyle sürükleyip bırakınca en yakın (ya da savrulma yönündeki) ekrana oturur.
  useEffect(() => {
    if (Platform.OS !== 'web' || !w) return;
    const node = scrollNode(ref.current);
    if (!node) return;
    node.style.overscrollBehaviorX = 'contain';
    // Yerine oturma elle canlandırılır: tarayıcının "smooth" kaydırması kapatılmış snap ile çakışıp başa dönebiliyor.
    let frame = 0;
    const off = mouseDrag(node, 'x', {
      fling: false,
      onStart: () => {
        cancelAnimationFrame(frame);
        node.style.scrollSnapType = 'none';
      },
      onEnd: (v) => {
        const from = node.scrollLeft;
        const at = from / w;
        const n = clamp(Math.abs(v) > 0.25 ? (v > 0 ? Math.floor(at) + 1 : Math.ceil(at) - 1) : Math.round(at));
        const to = n * w;
        const t0 = performance.now();
        const step = (now: number) => {
          const k = Math.min(1, (now - t0) / 280);
          node.scrollLeft = from + (to - from) * (1 - (1 - k) ** 3);
          if (k < 1) frame = requestAnimationFrame(step);
          else {
            node.style.scrollSnapType = '';
            setIndex(n);
          }
        };
        frame = requestAnimationFrame(step);
      },
    });
    return () => {
      off();
      cancelAnimationFrame(frame);
    };
  }, [w]);

  // Masaüstü: ← → tuşları
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(index + 1);
      else if (e.key === 'ArrowLeft') go(index - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [go, index]);

  const skip = () => {
    haptic.tap();
    markWelcomeSeen();
    onDone();
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + S.sm, paddingBottom: insets.bottom + S.lg }]} nativeID="zk-intro">
      <View style={[styles.inner, styles.top]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Önceki ekran"
          disabled={index === 0}
          onPress={() => go(index - 1)}
          hitSlop={12}
          style={[styles.back, index === 0 && { opacity: 0 }]}>
          <Svg width={22} height={22} viewBox="0 0 24 24">
            <Path d="M20 12H5M11 5l-7 7 7 7" stroke="#C9D3E3" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </Pressable>
        <Text style={styles.brand}>Zinciri Kırma</Text>
        <Pressable accessibilityRole="button" onPress={skip} hitSlop={12} style={styles.skip}>
          <Text style={styles.skipText}>{mode === 'auth' ? 'Atla' : 'Kapat'}</Text>
        </Pressable>
      </View>

      <ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}
        style={styles.pager}>
        {w
          ? SLIDES.map((s, i) => (
              <View key={s.key} style={[styles.slide, { width: w }]} accessibilityElementsHidden={i !== index} importantForAccessibility={i === index ? 'auto' : 'no-hide-descendants'}>
                <View style={styles.visual}>
                  <Visual k={s.key} color={s.color} active={i === index} />
                </View>
                <View style={[styles.inner, styles.copy]}>
                  <Text style={styles.title} accessibilityRole="header">
                    <Text style={{ color: s.color }}>{s.lead}</Text>
                    {s.rest}
                  </Text>
                  <Text style={styles.text}>{s.text}</Text>
                </View>
              </View>
            ))
          : null}
      </ScrollView>

      <View style={[styles.inner, styles.bottom]}>
        <View style={styles.dots} accessibilityRole="tablist">
          {SLIDES.map((s, i) => (
            <Pressable key={s.key} onPress={() => go(i)} hitSlop={8} accessibilityRole="tab" accessibilityLabel={`${i + 1}. ekran`} accessibilityState={{ selected: i === index }} aria-selected={i === index}>
              <Animated.View style={[styles.dot, i === index && { width: 28, backgroundColor: slide.color }, { transitionProperty: ['width', 'backgroundColor'], transitionDuration: '0.25s' }]} />
            </Pressable>
          ))}
        </View>
        <View style={styles.actions}>
          {index < LAST ? (
            <PillButton label="İleri" onPress={() => go(index + 1)} />
          ) : mode === 'auth' ? (
            <>
              <PillButton
                label="Hesap Oluştur"
                onPress={() => {
                  markWelcomeSeen();
                  onSignup?.();
                }}
              />
              <LinkButton
                label="Hesabım var · Giriş yap"
                onPress={() => {
                  markWelcomeSeen();
                  onSignin?.();
                }}
              />
            </>
          ) : (
            <PillButton label="Başla" onPress={skip} />
          )}
        </View>
      </View>
    </View>
  );
}

/** Ayarlar → "Tanıtımı Tekrar Gör": tam ekran, gece renklerinde. */
export function WelcomeReplay() {
  const replay = useWelcome((s) => s.replay);
  if (!replay) return null;
  return (
    <Modal visible animationType="fade" onRequestClose={markWelcomeSeen} statusBarTranslucent>
      <NightThemeProvider>
        <IntroSlides mode="replay" onDone={markWelcomeSeen} />
      </NightThemeProvider>
    </Modal>
  );
}

// ── Görseller ──────────────────────────────────────────────────────────────
function Visual({ k, color, active }: { k: SlideKey; color: string; active: boolean }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.visualInner}>
      <Halo color={color} />
      {k === 'chain' ? <ChainArt active={active} /> : k === 'pets' ? <PetsArt /> : k === 'claude' ? <BriefArt /> : <SiriArt color={color} />}
    </View>
  );
}

function Halo({ color }: { color: string }) {
  return (
    <Svg width={300} height={300} style={StyleSheet.absoluteFill} viewBox="0 0 300 300" preserveAspectRatio="xMidYMid meet">
      <Defs>
        <RadialGradient id={`zk-halo-${color.slice(1)}`} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={0.32} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={150} cy={150} r={150} fill={`url(#zk-halo-${color.slice(1)})`} />
    </Svg>
  );
}

function Pill({ text, color }: { text: string; color?: string }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.pill}>
      <Text style={[styles.pillText, color ? { color } : null]}>{text}</Text>
    </View>
  );
}

function ChainArt({ active }: { active: boolean }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.stack}>
      {active ? <ChainMeter demo streak={0} size={34} /> : <ChainMeter streak={30} size={34} />}
      <View style={styles.pills}>
        <Pill text="🔗 Her gün +1 halka" />
        <Pill text="⭐ Seviye atla" />
        <Pill text="🐠 Fanus canlanır" />
      </View>
    </View>
  );
}

const BOB = { from: { transform: [{ translateY: 0 }] }, to: { transform: [{ translateY: -9 }] } } as const;
const FISH: { id: SpriteId; x: number; y: number; w: number; s: string; flip?: boolean }[] = [
  { id: 'pink-fish', x: 26, y: 54, w: 78, s: '2.6s' },
  { id: 'blue-fish', x: 104, y: 36, w: 70, s: '3.1s', flip: true },
  { id: 'green-fish', x: 66, y: 108, w: 74, s: '2.2s' },
];

function PetsArt() {
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  return (
    <View style={styles.stack}>
      <View style={styles.orb}>
        <Svg width={200} height={200} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="zk-orb-water" cx="45%" cy="35%" r="70%">
              <Stop offset="0" stopColor="#7DF3E1" stopOpacity={0.95} />
              <Stop offset="1" stopColor="#0E7C86" stopOpacity={0.95} />
            </RadialGradient>
          </Defs>
          <Circle cx={100} cy={100} r={96} fill="url(#zk-orb-water)" />
          <Path d="M30 62 Q 100 44 170 62" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={3} fill="none" strokeLinecap="round" />
        </Svg>
        {FISH.map((f) => (
          <Animated.View
            key={f.id}
            style={[{ position: 'absolute', left: f.x, top: f.y }, !reduced && { animationName: BOB, animationDuration: f.s, animationIterationCount: 'infinite', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out' }]}>
            <Sprite id={f.id} w={f.w} h={f.w * 0.9} flip={f.flip} />
          </Animated.View>
        ))}
      </View>
      <View style={styles.pills}>
        <Pill text="🎸 Gitar" color="#FF9AB8" />
        <Pill text="📚 Kitap" color="#8EC5FF" />
        <Pill text="🏃 Koşu" color="#8EF0C0" />
      </View>
    </View>
  );
}

function BriefArt() {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.brief}>
      <View style={styles.briefHead}>
        <Text style={styles.briefSun}>☀️</Text>
        <Text style={styles.briefTitle}>Sabah brifingi</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>✨ Claude</Text>
        </View>
      </View>
      {['Bugün 4 görevin var, ilki 09:30', 'Zincir 12 gün 🔗 bugün de sürsün', 'Gündemden 3 kısa başlık'].map((line) => (
        <View key={line} style={styles.briefRow}>
          <View style={styles.bullet} />
          <Text style={styles.briefLine}>{line}</Text>
        </View>
      ))}
    </View>
  );
}

const BAR = { from: { transform: [{ scaleY: 0.3 }] }, to: { transform: [{ scaleY: 1 }] } } as const;

function SiriArt({ color }: { color: string }) {
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  return (
    <View style={styles.stack}>
      <View style={styles.alarmRow}>
        <Text style={styles.alarm}>⏰</Text>
        <Text style={styles.arrow}>→</Text>
        <View style={styles.bars}>
          {[0.55, 0.9, 0.7, 1, 0.6].map((h, i) => (
            <Animated.View
              key={i}
              style={[
                styles.bar,
                { height: 44 * h, backgroundColor: color },
                !reduced && { animationName: BAR, animationDuration: `${0.42 + i * 0.09}s`, animationIterationCount: 'infinite', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out' },
              ]}
            />
          ))}
        </View>
      </View>
      <View style={styles.say}>
        <Text style={styles.sayText}>“Günaydın! Bugün 4 görevin var, ilki 09:30.”</Text>
        <View style={styles.sayTail} />
      </View>
      <Pill text="🎙️ Siri · Jarvis" color={color} />
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.bg },
    inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: S.xl },
    top: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
    back: { width: 64, height: 36, justifyContent: 'center' },
    brand: { flex: 1, textAlign: 'center', color: t.textDim, fontSize: 14, fontWeight: '800', letterSpacing: 0.4 },
    skip: { width: 64, alignItems: 'flex-end', paddingVertical: S.sm },
    skipText: { color: t.text, fontSize: 15, fontWeight: '800' },
    pager: { flex: 1 },
    slide: { flex: 1, justifyContent: 'center' },
    visual: { flex: 1, minHeight: 230, alignItems: 'center', justifyContent: 'center' },
    visualInner: { width: 300, height: 300, maxHeight: '100%', alignItems: 'center', justifyContent: 'center' },
    copy: { paddingBottom: S.md, gap: S.md },
    title: { color: t.text, fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.6, textAlign: 'center' },
    text: { color: t.textDim, fontSize: 16, lineHeight: 23, fontWeight: '600', textAlign: 'center' },
    bottom: { gap: S.lg, paddingTop: S.md },
    dots: { flexDirection: 'row', justifyContent: 'center', gap: S.sm },
    dot: { width: 9, height: 9, borderRadius: t.r.pill, backgroundColor: 'rgba(255,255,255,0.28)' },
    actions: { gap: S.xs, minHeight: 110, justifyContent: 'flex-start' },
    stack: { alignItems: 'center', gap: S.lg },
    pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: S.sm, maxWidth: 300 },
    pill: { paddingHorizontal: S.md, paddingVertical: 6, borderRadius: t.r.pill, backgroundColor: 'rgba(255,255,255,0.1)' },
    pillText: { color: t.text, fontSize: 13, fontWeight: '800' },
    orb: { width: 200, height: 200, borderRadius: t.round(100), borderWidth: t.edge(2), borderColor: 'rgba(255,255,255,0.45)', overflow: 'hidden' },
    brief: { width: 280, gap: S.sm, padding: S.lg, borderRadius: t.r.lg, backgroundColor: 'rgba(255,255,255,0.1)' },
    briefHead: { flexDirection: 'row', alignItems: 'center', gap: S.sm, marginBottom: S.xs },
    briefSun: { fontSize: 22 },
    briefTitle: { flex: 1, color: t.text, fontSize: 17, fontWeight: '800' },
    badge: { paddingHorizontal: S.sm, paddingVertical: 3, borderRadius: t.r.pill, backgroundColor: 'rgba(167,139,250,0.28)' },
    badgeText: { color: '#D9CCFF', fontSize: 12, fontWeight: '800' },
    briefRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    bullet: { width: 7, height: 7, borderRadius: t.round(4), backgroundColor: '#A78BFA' },
    briefLine: { flex: 1, color: t.textDim, fontSize: 14, fontWeight: '700' },
    alarmRow: { flexDirection: 'row', alignItems: 'center', gap: S.md },
    alarm: { fontSize: 54 },
    arrow: { color: t.textDim, fontSize: 26, fontWeight: '800' },
    bars: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 48 },
    bar: { width: 7, borderRadius: t.round(4) },
    say: { maxWidth: 270, paddingVertical: S.md, paddingHorizontal: S.lg, borderRadius: t.r.lg, backgroundColor: '#FFFFFF' },
    sayText: { color: '#14192D', fontSize: 16, lineHeight: 22, fontWeight: '800', textAlign: 'center' },
    sayTail: { position: 'absolute', top: -7, left: '50%', marginLeft: -8, width: 16, height: 16, backgroundColor: '#FFFFFF', transform: [{ rotate: '45deg' }] },
  });
