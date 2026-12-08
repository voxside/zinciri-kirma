// Fanusa üstten inen zincir: 2.5D halka sprite'ları (chain-link-base, chain-link-gold) dikeyde üst üste. Her sprite iki
// halkadır; ardışık günlerin ortak halkası tam üst üste gelir, zincir "halka-kılıf-halka" diye kesintisiz okunur.
// Tam gün altın, kurtarılan gün şampanya-titanyum, esneme günü buzlu, kırık gün yamuk ve soluk.
//
// Görev bitince yukarıdan aşağı kısa bir altın enerji nabzı akar, fanusun bağlantı noktası parlar. Yalnızca transform ve
// opacity canlanır; hareket azaltıldıysa nabız ve parıltı durur.

import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { cancelAnimation, Easing, type SharedValue, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { haptic } from '@/lib/haptics';
import type { ChainStatus } from '@/types/models';
import { Sprite } from './sea-art';

/**
 * Sprite ölçüleri (scripts/process-sprites.mjs çıktısından ölçüldü): halka merkezlerinin yüksekliğe oranı ve gövdenin
 * yatay merkezi. Altın sprite'ın etrafında ışık payı var; gövdesi tabanınkiyle aynı boya ölçeklenir.
 */
const BASE = { aspect: 255 / 128, cx: 0.496, ringTop: 0.257, ringBottom: 0.744, ringR: 0.214 };
const GOLD = { aspect: 306 / 227, cx: 0.579, ringTop: 0.293, scale: 1.194 };

export interface ChainLink {
  day: string;
  state: ChainStatus | 'none';
}

export interface ChainGeo {
  /** Bir sprite'ın (taban) genişliği ve yüksekliği */
  w: number;
  h: number;
  /** Ardışık günler arası */
  stride: number;
  /** Halka dış yarıçapı (dikey) */
  ringR: number;
}

export function chainGeo(linkW: number): ChainGeo {
  const h = linkW * BASE.aspect;
  return { w: linkW, h, stride: (BASE.ringBottom - BASE.ringTop) * h, ringR: BASE.ringR * h };
}

const STATE_LOOK: Record<ChainLink['state'], { filter?: string; opacity: number }> = {
  full: { opacity: 1 },
  saved: { opacity: 1 },
  frozen: { filter: 'sepia(0.25) hue-rotate(165deg) saturate(1.7) brightness(1.12)', opacity: 0.95 },
  broken: { filter: 'grayscale(0.7) brightness(0.8)', opacity: 0.55 },
  in_progress: { opacity: 0.7 },
  // Kaydı olmayan gün (ilk günlerde hepsi): yine dolu, gümüş bir halka. Soluk çizilince fanus havada asılı duruyordu.
  none: { filter: 'grayscale(0.3)', opacity: 0.9 },
};

/**
 * links[0] dün: en altta, fanusa takılı. attachY: en alttaki halkanın merkezi. Aşağıdakiler üstte çizilir (halka
 * üst üste binince alttaki öne çıkar).
 */
export function SpriteChain({ cx, attachY, linkW, links, onInspect }: { cx: number; attachY: number; linkW: number; links: ChainLink[]; onInspect: (day: string) => void }) {
  const g = chainGeo(linkW);
  const gh = g.h * GOLD.scale;
  const gw = gh / GOLD.aspect;
  const items = links
    .map((l, i) => ({ l, yB: attachY - i * g.stride }))
    .filter(({ yB }) => yB + g.ringR > -g.h)
    .reverse();
  return (
    <>
      {items.map(({ l, yB }) => {
        const yT = yB - g.stride;
        const look = STATE_LOOK[l.state];
        const broken = l.state === 'broken';
        return l.state === 'full' ? (
          <Sprite key={l.day} id="chain-link-gold" w={gw} h={gh} style={{ position: 'absolute', left: cx - GOLD.cx * gw, top: yT - GOLD.ringTop * gh }} />
        ) : (
          <Sprite
            key={l.day}
            id="chain-link-base"
            w={g.w}
            h={g.h}
            filter={look.filter}
            style={[
              { position: 'absolute', left: cx - BASE.cx * g.w, top: yT - BASE.ringTop * g.h, opacity: look.opacity },
              broken && { transform: [{ translateX: g.w * 0.12 }, { rotate: '16deg' }] },
            ]}
          />
        );
      })}
      {items.map(({ l, yB }) => (
        <Pressable
          key={`t-${l.day}`}
          accessibilityRole="button"
          accessibilityLabel={`${l.day} gününü incele`}
          onPress={() => {
            haptic.tap();
            onInspect(l.day);
          }}
          style={{ position: 'absolute', left: cx - 32, top: yB - g.stride, width: 64, height: g.stride }}
        />
      ))}
    </>
  );
}

/** Zincirde aşağı akan altın nabız ve fanus bağlantısındaki parıltı. `pulse`: 0→1 bir akış; -1 bekliyor. */
export function ChainGlow({ cx, attachY, linkW, pulse, still }: { cx: number; attachY: number; linkW: number; pulse: SharedValue<number>; still: boolean }) {
  const blobH = linkW * 2.6;
  const blobW = linkW * 1.5;
  const flow = useAnimatedStyle(() => {
    const p = pulse.get();
    return {
      opacity: p < 0 ? 0 : p < 0.1 ? p / 0.1 : p > 0.9 ? (1 - p) / 0.1 : 1,
      transform: [{ translateY: -blobH + (attachY + blobH * 0.4) * Math.max(0, p) }],
    };
  });
  // Bağlantı parıltısı: hafifçe nefes alır, nabız gelince parlar.
  const breathe = useSharedValue(0.55);
  useEffect(() => {
    if (still) return;
    breathe.set(withRepeat(withTiming(0.85, { duration: 1800, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(breathe);
  }, [still, breathe]);
  const knot = useAnimatedStyle(() => {
    const p = pulse.get();
    const flash = p > 0.8 ? Math.sin(((p - 0.8) / 0.2) * Math.PI) : 0;
    return { opacity: Math.min(1, breathe.get() + flash * 0.6), transform: [{ scale: 1 + flash * 0.35 }] };
  });
  const k = linkW * 2.2;
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} pointerEvents="none">
      <Animated.View style={[{ position: 'absolute', left: cx - blobW / 2, top: 0, width: blobW, height: blobH, mixBlendMode: 'screen' }, flow]}>
        <Svg width={blobW} height={blobH}>
          <Defs>
            <LinearGradient id="zk-pulse" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FBBF24" stopOpacity={0} />
              <Stop offset="0.55" stopColor="#FFE08A" stopOpacity={0.95} />
              <Stop offset="1" stopColor="#FBBF24" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={blobW} height={blobH} rx={blobW / 2} fill="url(#zk-pulse)" />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: cx - k / 2, top: attachY - k / 2, width: k, height: k, mixBlendMode: 'screen' }, knot]}>
        <Svg width={k} height={k}>
          <Defs>
            <RadialGradient id="zk-knot" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#FFF4C2" stopOpacity={0.9} />
              <Stop offset="0.45" stopColor="#FBBF24" stopOpacity={0.35} />
              <Stop offset="1" stopColor="#FBBF24" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={k / 2} cy={k / 2} rx={k / 2} ry={k / 2} fill="url(#zk-knot)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** Nabzı başlatır (görev bitince). */
export function firePulse(pulse: SharedValue<number>) {
  pulse.set(0);
  pulse.set(withTiming(1, { duration: 1150, easing: Easing.inOut(Easing.cubic) }, () => pulse.set(-1)));
}
