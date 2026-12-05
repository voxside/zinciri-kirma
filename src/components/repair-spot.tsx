// Kırık zincir: halkanın içi boş ve çatlak durur. Tek dokunuşla onarılır (çatlak birleşir, zincir parlar),
// ardından kadro yeniden seçilir.

import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { create } from 'zustand';

import type { Theme } from '@/constants/theme';
import { CoinArt } from '@/glass/creatures';
import { useGame } from '@/hooks/use-game';
import { usePixelScene } from '@/hooks/use-pixel-scene';
import { useToday } from '@/hooks/use-day';
import { useChainShown } from '@/hooks/use-loss';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { isTimeTraveling, useSimulated, useTimeStore } from '@/lib/app-time';
import { celebrate } from '@/lib/celebrate';
import { setCreative, useCreativeOn } from '@/lib/creative';
import { isLinkIntact, taskPoints } from '@/lib/chain';
import { haptic } from '@/lib/haptics';
import { tasksToGo } from '@/shared/economy';
import { payRepair } from '@/store/settings-store';
import { useStyles } from '@/theme/theme-context';
import { crackPaths, pixelCrackPaths } from './fracture';
import { RING_PX } from '@/pixel/pixel-ring';
import { Mend } from './mend';
import { RebuildSheet } from './rebuild-sheet';

/** Onarım sürerken ve kadro seçilirken halka boş kalır. */
export const useRepairUi = create<{ step: 'idle' | 'mend' | 'team'; seed: string }>(() => ({ step: 'idle', seed: '' }));

/** Halkanın içi boş mu (kırık ya da kadro seçiliyor)? */
export function useChainEmpty(): boolean {
  const { broken } = useChainShown();
  const step = useRepairUi((s) => s.step);
  return broken || step !== 'idle';
}

/** left/top/size: halka kutusu */
export function RepairSpot({ left, top, size }: { left: number; top: number; size: number }) {
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  const { broken, loss } = useChainShown();
  const { step, seed } = useRepairUi();
  const game = useGame();
  const creative = useCreativeOn();
  const { today, todayTasks, progress } = useToday();
  const simulated = useSimulated();
  const pixel = usePixelScene();
  const R = size * 0.4;
  const crack = useMemo(() => (broken && loss && !pixel ? crackPaths(R, loss) : null), [broken, loss, R, pixel]);
  // Piksel sahnede çatlak halkanın piksel ızgarasına oturan opak karelerdir.
  const pixelCrack = useMemo(() => (broken && loss && pixel ? pixelCrackPaths(R, loss, size / RING_PX, size / 2) : null), [broken, loss, R, pixel, size]);

  const cost = game.repairCost;
  const ready = game.coins >= cost;
  const pending = todayTasks.filter((x) => x.status === 'pending').map(taskPoints);
  const togo = ready ? 0 : tasksToGo(cost - game.coins, pending, today, game.live, game.economy, pending.length > 0 && !isLinkIntact(progress.status));

  const repair = () => {
    if (!loss || !ready) return;
    haptic.success();
    useRepairUi.setState({ step: reduced ? 'team' : 'mend', seed: loss });
    if (creative) setCreative({ chain: 'saglam', breaking: false });
    else if (isTimeTraveling()) useTimeStore.setState((s) => ({ simRepairs: [...s.simRepairs, loss] }));
    else payRepair(loss, cost);
  };

  return (
    <>
      {crack && step === 'idle' ? (
        <View style={[styles.box, { left, top, width: size, height: size }]} pointerEvents="none">
          <Svg width={size} height={size} viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}>
            <Path d={crack.holes} fill="#04121C" fillOpacity={0.5} />
            <Path d={crack.lines} stroke="#0A1828" strokeOpacity={0.35} strokeWidth={3.4} fill="none" strokeLinecap="round" />
            <Path d={crack.lines} stroke="#FFFFFF" strokeOpacity={0.9} strokeWidth={1.3} fill="none" strokeLinecap="round" />
          </Svg>
        </View>
      ) : null}
      {pixelCrack && step === 'idle' ? (
        <View style={[styles.box, { left, top, width: size, height: size }]} pointerEvents="none">
          <Svg width={size} height={size} viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}>
            <G shapeRendering="crispEdges">
              <Path d={pixelCrack.holes} fill="#04121C" fillOpacity={0.6} />
              <Path d={pixelCrack.shadow} fill="#0A1828" fillOpacity={0.4} />
              <Path d={pixelCrack.lines} fill="#FFFFFF" />
            </G>
          </Svg>
        </View>
      ) : null}
      {step === 'mend' ? (
        <Mend
          pixel={pixel}
          size={size}
          left={left}
          top={top}
          seed={seed}
          onEnd={() => {
            celebrate('saved');
            useRepairUi.setState({ step: 'team' });
          }}
        />
      ) : null}
      {broken && step === 'idle' ? (
        <View style={[styles.box, styles.center, { left, top, width: size, height: size }]} pointerEvents="box-none">
          <Pressable
            onPress={repair}
            disabled={!ready}
            accessibilityRole="button"
            aria-disabled={!ready}
            accessibilityLabel={ready ? `Zinciri onar, ${cost} Halka` : `Zinciri onarmak için ${cost} Halka gerekiyor, ${togo} görev daha`}
            style={({ pressed }) => [styles.btn, ready ? styles.ready : styles.wait, pressed && { opacity: 0.8 }]}>
            <View style={styles.row}>
              <Text style={[styles.label, ready && styles.labelReady]}>Zinciri onar</Text>
              <CoinArt />
              <Text style={[styles.label, ready && styles.labelReady]}>{cost}</Text>
            </View>
            {ready ? null : (
              <>
                <View style={styles.bar}>
                  <View style={[styles.fill, { width: `${Math.min(1, game.coins / cost) * 100}%` }]} />
                </View>
                <Text style={styles.small}>{togo} görev daha</Text>
              </>
            )}
            {simulated ? <Text style={styles.small}>{creative ? 'yaratıcı mod' : 'simülasyon'}</Text> : null}
          </Pressable>
        </View>
      ) : null}
      {step === 'team' ? <RebuildSheet onClose={() => useRepairUi.setState({ step: 'idle' })} /> : null}
    </>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    box: { position: 'absolute', zIndex: 3 },
    center: { alignItems: 'center', justifyContent: 'center' },
    btn: { minHeight: 52, minWidth: 132, justifyContent: 'center', gap: 4, paddingHorizontal: 14, paddingVertical: 8, borderRadius: t.r.md, borderWidth: t.edge(1) },
    ready: { backgroundColor: t.accent, borderColor: t.accent },
    wait: { backgroundColor: t.sheetBg, borderColor: t.border, ...t.panel() },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    label: { color: t.text, fontSize: 15, fontWeight: '800' },
    labelReady: { color: t.onAccent },
    bar: { height: 6, borderRadius: t.r.pill, backgroundColor: t.surface2, overflow: 'hidden' },
    fill: { height: 6, backgroundColor: t.accent },
    small: { color: t.textDim, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  });
