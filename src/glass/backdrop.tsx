// Uygulamanın tek arka planı: şelaleli vadi resmi (assets/backgrounds/scene-master.webp) ve üstünde günün saatinin
// ışığı. Sabah sıcak, gündüz ferah, akşam turuncu, gece lacivert; geceleri resimdeki güneş ay ışığına döner ve yıldızlar
// göz kırpar. Renk katmanları yalnızca arka plan rengini yumuşakça değiştirir; yıldızlar yalnızca opaklıkla canlanır.
// Yazı dolu sekmelerde resmin önüne hafif bir tül iner (okunurluk).

import { usePathname } from 'expo-router';
import { memo, useMemo, useState } from 'react';
import { Image, type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useScenery } from '@/hooks/use-scenery';
import { useAppNow } from '@/lib/app-time';
import { ambientAt, css } from '@/shared/ambient';
import { skyMinute } from '@/shared/sky';
import { useTheme } from '@/theme/theme-context';

const BG = require('@/assets/backgrounds/scene-master.webp');
/** Resmin doğal boyu ve içindeki güneşin merkezi/yarıçapı (piksel) */
const IMG = { w: 896, h: 1200, sunX: 448, sunY: 338, sunR: 56 };

const FADE = { transitionProperty: 'backgroundColor', transitionDuration: '1.4s', transitionTimingFunction: 'ease' } as const;

export function SceneBackdrop() {
  const t = useTheme();
  const now = useAppNow();
  const live = useScenery();
  const reduced = useReducedMotion();
  const home = usePathname() === '/';
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (Math.abs(s.w - width) < 2 && Math.abs(s.h - height) < 2 ? s : { w: width, h: height }));
  };
  const date = new Date(now);
  const step = Math.floor(skyMinute(date.getHours() * 60 + date.getMinutes(), t.mode) / 5) * 5;
  const amb = useMemo(() => ambientAt(step), [step]);

  // "cover": resmin ekrana göre ölçeği ve kayması; güneş ekranda nereye düşüyor?
  const k = size.w ? Math.max(size.w / IMG.w, size.h / IMG.h) : 0;
  const sun = { x: (size.w - IMG.w * k) / 2 + IMG.sunX * k, y: (size.h - IMG.h * k) / 2 + IMG.sunY * k, r: IMG.sunR * k };
  const night = amb.stars;

  return (
    <View style={styles.root} pointerEvents="none" onLayout={onLayout} aria-hidden>
      {/* Web'de Image kendi boyutunu (896x1200) satır içi yazar; genişlik/yükseklik verilmezse ekranı doldurmaz */}
      <Image source={BG} resizeMode="cover" style={styles.image} accessibilityIgnoresInvertColors />
      <Animated.View style={[styles.fill, styles.multiply, FADE, { backgroundColor: css(amb.shade) }]} />
      <Animated.View style={[styles.fill, styles.screen, FADE, { backgroundColor: css(amb.glow) }]} />
      {/* Yazı dolu sekmelerde gök cismi çizilmez, yıldızlar söner: kartların arkasında leke gibi durmasın */}
      {k && home ? <Light x={sun.x} y={sun.y} r={sun.r} night={night} /> : null}
      {night > 0.02 && k ? <Stars w={size.w} h={sun.y + sun.r * 2} opacity={home ? night : night * 0.35} twinkle={live && !reduced && home} /> : null}
      {!home ? <Animated.View style={[styles.fill, FADE, { backgroundColor: t.mode === 'night' ? 'rgba(20,25,45,0.5)' : 'rgba(244,246,251,0.42)' }]} /> : null}
    </View>
  );
}

/** Resimdeki güneşin ışığı: gündüz sıcak hale, gece soğuk ay diski ve ay ışığı. İkisi geçişte üst üste karışır. */
function Light({ x, y, r, night }: { x: number; y: number; r: number; night: number }) {
  const halo = r * 7;
  const disc = r * 1.05;
  return (
    <View style={[styles.fill, styles.screen]}>
      <Svg width={x + halo} height={y + halo} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Defs>
          <RadialGradient id="zk-sun" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFE7A8" stopOpacity={0.55} />
            <Stop offset="0.35" stopColor="#FFC778" stopOpacity={0.18} />
            <Stop offset="1" stopColor="#FFC778" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="zk-moon-glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#CFE0FF" stopOpacity={0.5} />
            <Stop offset="0.3" stopColor="#9DB8FF" stopOpacity={0.16} />
            <Stop offset="1" stopColor="#9DB8FF" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="zk-moon" cx="42%" cy="38%" r="60%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset="0.55" stopColor="#E6ECF8" stopOpacity={0.92} />
            <Stop offset="0.85" stopColor="#C3CFE6" stopOpacity={0.8} />
            <Stop offset="1" stopColor="#C3CFE6" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {night < 0.98 ? <Ellipse cx={x} cy={y} rx={halo} ry={halo * 0.8} fill="url(#zk-sun)" opacity={1 - night} /> : null}
        {night > 0.02 ? (
          <>
            <Ellipse cx={x} cy={y} rx={halo * 0.8} ry={halo * 0.7} fill="url(#zk-moon-glow)" opacity={night} />
            <Ellipse cx={x} cy={y - r * 0.2} rx={disc} ry={disc} fill="url(#zk-moon)" opacity={night * 0.7} />
          </>
        ) : null}
      </Svg>
    </View>
  );
}

const rnd = (i: number, s: number) => {
  const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const STARS = Array.from({ length: 36 }, (_, i) => ({ x: rnd(i, 1), y: rnd(i, 2) ** 1.3, r: 0.6 + rnd(i, 3) * 1.3, a: 0.4 + rnd(i, 4) * 0.6, s: 2.4 + rnd(i, 5) * 3.6, d: rnd(i, 6) }));
const TWINKLE = { '0%': { opacity: 1 }, '50%': { opacity: 0.25 }, '100%': { opacity: 1 } } as const;

/** Gökyüzünün üst kısmında yıldızlar; canlı arka plan açıksa her biri kendi hızında göz kırpar. */
const Stars = memo(function Stars({ w, h, opacity, twinkle }: { w: number; h: number; opacity: number; twinkle: boolean }) {
  return (
    <View style={[styles.fill, { opacity }]}>
      {STARS.map((s, i) => (
        <Animated.View
          key={i}
          style={[
            { position: 'absolute', left: s.x * w, top: s.y * h, width: s.r * 2, height: s.r * 2, borderRadius: s.r, backgroundColor: '#FFFFFF', opacity: s.a },
            twinkle && { animationName: TWINKLE, animationDuration: `${s.s.toFixed(2)}s`, animationDelay: `${(-s.d * s.s).toFixed(2)}s`, animationIterationCount: 'infinite', animationTimingFunction: 'ease-in-out' },
          ]}
        />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  image: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  fill: { ...StyleSheet.absoluteFill },
  multiply: { mixBlendMode: 'multiply' },
  screen: { mixBlendMode: 'screen' },
});
