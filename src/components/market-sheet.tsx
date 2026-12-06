// Market: tek panel, tek dokunuşla satın alma. Alınan hemen takılır; birkaç saniye geri alınabilir.

import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { CoinArt } from '@/glass/creatures';
import { CompanionArt, Halo, ItemArt, KorArt, RingFrame } from '@/glass/wardrobe';
import { type MarketRow, useMarket } from '@/hooks/use-market';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { celebrate } from '@/lib/celebrate';
import { useCreativeOn } from '@/lib/creative';
import { loadCharacters } from '@/lib/characters';
import { haptic } from '@/lib/haptics';
import { purchaseTimes } from '@/lib/game-state';
import { COMEBACK, MOMENTUM_MAX } from '@/shared/economy';
import { inventoryOf, lifeKey, spentSince } from '@/shared/loss';
import { buyKey, priceOf, SLOT_LABEL, TIER_LABEL, type Tier } from '@/shared/market';
import { equippedItems, repairList, type SettingsMap } from '@/shared/settings';
import { useAppStore } from '@/store/app-store';
import { buyItem, chooseCat, equipItem, placeFigure, useSettings } from '@/store/settings-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import { SheetHeader, sheetTop } from './sheet-ui';
import { CatChoice, FigureChoice, synergyText, x } from './team-picker';

const UNDO_MS = 8000;
/** En güncel kayda göre sıfırlamadan beri harcanan */
const spentNow = (entries: SettingsMap, from?: number) =>
  spentSince([...purchaseTimes(entries), ...repairList(entries).map((r) => ({ price: r.price, at: Date.parse(r.at) }))], from);
const num = (n: number) => n.toLocaleString('tr-TR');
const times = (m: number) => `${m.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}x`;

interface Undo {
  key: string;
  name: string;
  slot: string | null;
  /** Alımdan önce o yerde takılı olan */
  before: string;
}

export function MarketSheet({ onClose }: { onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { rows, simulated, game, loadout } = useMarket();
  const { economy } = game;
  const creative = useCreativeOn();
  const [undo, setUndo] = useState<Undo | null>(null);
  const today = useAppStore((s) => s.today);

  useEffect(() => {
    void loadCharacters();
  }, []);
  useEffect(() => {
    if (!undo) return;
    const id = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(id);
  }, [undo]);

  const buy = (row: MarketRow) => {
    if (simulated || game.chain === 'kirik') return;
    // Hızlı çift dokunuşta iki kez ödenmesin: en güncel kayda bakılır.
    const entries = useSettings.getState().entries;
    const bought = inventoryOf(purchaseTimes(entries), game.cut?.at);
    const base = buyKey(row.item, bought, today);
    const key = lifeKey(base, game.loss);
    const price = priceOf(row.item, bought);
    if (price !== row.price || (bought[base] ?? 0) > 0 || game.minted - spentNow(entries, game.cut?.at) < price) return;
    const slot = row.item.daily || row.item.series ? null : row.item.slot;
    buyItem(key, price, slot ? { slot, id: row.item.id } : undefined);
    setUndo({ key, name: row.item.name, slot, before: slot ? (equippedItems(entries)[slot] ?? '') : '' });
    celebrate('goal');
  };
  const revert = (u: Undo) => {
    haptic.tap();
    buyItem(u.key, 0, u.slot ? { slot: u.slot, id: u.before } : undefined);
    setUndo(null);
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.flex}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat" />
        <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.md }]}>
          <SheetHeader title="Market" onClose={onClose} right={<Balance coins={game.coins} />} />

          <View style={styles.stats}>
            <Stat label="Bugün" value={`+${num(economy.today.total)}`} />
            <Stat label="Zincir" value={times(economy.multiplier)} />
            <Stat label="Figür" value={times(game.figure.mult)} />
            <View style={styles.power} accessible accessibilityLabel={`Zincir gücü ${economy.momentum} / ${MOMENTUM_MAX}`}>
              <Text style={styles.statLabel}>Zincir gücü</Text>
              <View style={styles.dots}>
                {Array.from({ length: MOMENTUM_MAX }, (_, i) => (
                  <View key={i} style={[styles.dot, i < economy.momentum && styles.dotOn]} />
                ))}
              </View>
            </View>
          </View>

          {economy.comeback ? (
            <Text style={styles.back}>
              {economy.today.comeback
                ? `Zincirine döndün: +${COMEBACK} Halka.`
                : `Çarpanın ${times(economy.multiplier)}. Bugünün halkasını tamamla, +${COMEBACK} dönüş bonusu al.`}
            </Text>
          ) : null}
          {game.xp > 0 ? <Text style={styles.warn}>Zincir bir gün kırılırsa seviyen, Halka’n ve aldıkların sıfırlanır.</Text> : null}
          {simulated ? <Text style={styles.back}>{creative ? 'Yaratıcı Mod açık: figürleri zaman panelinden dene, market kapalı.' : 'Zaman simülasyonunda satın alma kapalı.'}</Text> : null}

          {undo ? (
            <View style={styles.undo} accessibilityLiveRegion="polite">
              <Text style={styles.undoText} numberOfLines={1}>
                {undo.name} senin
              </Text>
              <Pressable onPress={() => revert(undo)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${undo.name} alımını geri al`}>
                <Text style={styles.link}>Geri al</Text>
              </Pressable>
            </View>
          ) : null}

          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.stage} accessible accessibilityLabel="Önizleme">
              {loadout.frame ? <RingFrame id={loadout.frame.id} size={170} style={styles.center} /> : null}
              {loadout.glow ? (
                <View style={styles.center}>
                  <Halo size={150} />
                </View>
              ) : null}
              <View>
                {game.chain === 'kirik' ? <Text style={styles.statLabel}>Zincirin boş</Text> : <KorArt mood="happy" size={104} />}
              </View>
              {loadout.companion ? (
                <View style={styles.buddy}>
                  <CompanionArt item={loadout.companion} size={54} />
                </View>
              ) : null}
            </View>

            <View style={{ gap: S.sm }}>
              <Text style={styles.tier}>Başlangıç kadrosu</Text>
              {game.chain === 'kirik' ? (
                <Text style={styles.back}>Zincir kırık. Ana ekranda onar ({game.repairCost} Halka), sonra kadronu yeniden kur.</Text>
              ) : (
                <>
                  <CatChoice value={game.cat} onChange={(id) => chooseCat(id)} />
                  <FigureChoice value={game.placed.map((p) => p.id)} onToggle={placeFigure} />
                </>
              )}
            </View>

            {([1, 2, 3] as Tier[]).map((tier) => (
              <View key={tier} style={{ gap: S.sm }}>
                <Text style={styles.tier}>{TIER_LABEL[tier]}</Text>
                <View style={styles.grid}>
                  {rows
                    .filter((r) => r.item.tier === tier)
                    .map((r) => (
                      <Card key={r.item.id} row={r} coins={game.coins} disabled={simulated} broken={game.chain === 'kirik'} onBuy={() => buy(r)} />
                    ))}
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Balance({ coins }: { coins: number }) {
  const styles = useStyles(makeStyles);
  const reduced = useReducedMotion();
  const v = useSharedValue(1);
  const last = useRef(coins);
  useEffect(() => {
    if (last.current === coins) return;
    last.current = coins;
    if (!reduced) v.set(withSequence(withTiming(1.18, { duration: 120 }), withSpring(1, { damping: 12 })));
  }, [coins, reduced, v]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: v.get() }] }));
  return (
    <Animated.View style={[styles.balance, pop]} accessible accessibilityLabel={`Bakiye ${coins} Halka`}>
      <CoinArt px={2.6} />
      <Text style={styles.balanceText}>{num(coins)}</Text>
      <Text style={styles.statLabel}>Halka</Text>
    </Animated.View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const styles = useStyles(makeStyles);
  return (
    <View accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function Card({ row, coins, disabled, broken, onBuy }: { row: MarketRow; coins: number; disabled: boolean; broken: boolean; onBuy: () => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const { item, offer, price, equipped, count, togo } = row;
  const part = Math.min(1, coins / price);
  const open = offer === 'ready' && !disabled;
  const wearable = offer === 'owned' && !item.daily;
  const press = () => {
    if (open) onBuy();
    else if (wearable) {
      haptic.tap();
      equipItem(item.slot, equipped ? '' : item.id);
      // Efekt takılınca bir kez oynar (önizleme)
      if (!equipped && (item.slot === 'confetti' || item.slot === 'glow' || item.slot === 'frame')) celebrate('goal');
    }
  };
  const need = broken ? 'Önce zinciri onar' : item.need?.streak ? `${item.need.streak} günlük zincirle açılır` : item.need?.owned ? `${item.need.owned} ürünle açılır` : '';
  const status = offer === 'near' ? `Neredeyse hazır! ${togo} görev daha` : offer === 'far' ? `${num(price - coins)} Halka kaldı` : offer === 'locked' ? need : '';
  const action = item.daily ? 'Bugün açık' : equipped ? 'Takılı' : 'Tak';

  return (
    <Pressable
      onPress={press}
      disabled={!open && !wearable}
      accessibilityRole="button"
      aria-disabled={!open && !wearable}
      aria-selected={equipped}
      accessibilityLabel={[item.name, SLOT_LABEL[item.slot], item.mult ? `${x(item.mult)} kazanç` : '', synergyText(item.tag), offer === 'owned' ? action : `${price} Halka`, status].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.card, equipped && styles.cardOn, offer === 'near' && styles.cardNear, pressed && { opacity: 0.75 }]}>
      <View style={[styles.art, (offer === 'locked' || offer === 'far') && { opacity: 0.72 }]}>
        <ItemArt item={item} size={64} />
      </View>
      <Text style={styles.name} numberOfLines={1}>
        {item.name}
        {count ? ` ×${count}` : ''}
      </Text>
      <Text style={styles.slot}>{SLOT_LABEL[item.slot]}</Text>
      {item.mult ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{x(item.mult)} Kazanç</Text>
          {item.tag ? <Text style={styles.badgeSub}>{synergyText(item.tag)}</Text> : null}
        </View>
      ) : null}

      {offer === 'owned' ? (
        <View style={[styles.btn, equipped ? styles.btnOn : styles.btnSoft]}>
          <Text style={[styles.btnText, { color: equipped ? t.primary : t.text }]}>{action}</Text>
        </View>
      ) : offer === 'ready' ? (
        <View style={[styles.btn, styles.btnBuy, disabled && { opacity: 0.5 }]}>
          <Text style={[styles.btnText, { color: t.onAccent }]}>Al</Text>
          <CoinArt />
          <Text style={[styles.btnText, { color: t.onAccent }]}>{num(price)}</Text>
        </View>
      ) : (
        <View style={{ gap: 4, alignSelf: 'stretch' }}>
          <View style={styles.price}>
            <CoinArt />
            <Text style={styles.priceText}>{num(price)}</Text>
          </View>
          {offer === 'locked' ? null : (
            <View style={styles.bar}>
              <View style={[styles.barFill, { width: `${part * 100}%` }, offer === 'near' && { backgroundColor: t.accent }]} />
            </View>
          )}
          <Text style={[styles.status, offer === 'near' && { color: t.accentText, fontWeight: '800' }]}>{status}</Text>
        </View>
      )}
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: t.backdrop },
    sheet: {
      backgroundColor: t.sheetBg,
      borderWidth: t.edge(3),
      borderColor: t.border,
      padding: S.lg,
      gap: S.md,
      borderTopLeftRadius: t.r.xl,
      borderTopRightRadius: t.r.xl,
      maxHeight: '92%',
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
      ...t.sheet(),
    },
    balance: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    balanceText: { color: t.text, ...t.type.num, fontSize: 22 },
    stats: { flexDirection: 'row', alignItems: 'center', gap: S.lg },
    statLabel: { color: t.textDim, fontSize: 12, fontWeight: '700' },
    statValue: { color: t.text, ...t.type.num, fontSize: 18 },
    power: { flex: 1, gap: 6 },
    dots: { flexDirection: 'row', gap: 3 },
    dot: { flex: 1, height: 8, borderRadius: t.r.pill, backgroundColor: t.surface2 },
    dotOn: { backgroundColor: t.primary },
    back: {
      color: t.text,
      fontSize: 14,
      lineHeight: 20,
      paddingHorizontal: S.md,
      paddingVertical: S.sm,
      borderRadius: t.r.md,
      backgroundColor: 'rgba(255,122,89,0.16)',
    },
    warn: { color: t.accentText, fontSize: 13, fontWeight: '700' },
    undo: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: S.md,
      paddingHorizontal: S.md,
      minHeight: 44,
      borderRadius: t.r.md,
      backgroundColor: t.primarySoft,
    },
    undoText: { color: t.text, fontSize: 15, fontWeight: '800', flex: 1 },
    link: { color: t.primary, fontSize: 15, fontWeight: '800' },
    content: { gap: S.lg, paddingBottom: S.md },
    stage: {
      height: 168,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: t.r.lg,
      backgroundColor: t.well,
      borderWidth: t.edge(1),
      borderColor: t.border,
      overflow: 'hidden',
    },
    center: { position: 'absolute' },
    buddy: { position: 'absolute', left: '50%', top: 14, marginLeft: -124 },
    tier: { color: t.text, ...t.type.heading },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    card: {
      flexGrow: 1,
      flexBasis: 140,
      maxWidth: 200,
      alignItems: 'center',
      gap: 4,
      padding: S.md,
      borderRadius: t.r.lg,
      backgroundColor: t.surface,
      ...t.panel(),
    },
    // Takılı ve neredeyse hazır kartlar ince çerçeveyle değil, yumuşak renkli camla ayrışır
    cardOn: { backgroundColor: t.primarySoft },
    cardNear: { backgroundColor: 'rgba(251,191,36,0.2)' },
    art: { height: 68, justifyContent: 'center' },
    name: { color: t.text, fontSize: 15, fontWeight: '800', maxWidth: '100%' },
    slot: { color: t.textDim, fontSize: 12, fontWeight: '600', marginBottom: 4 },
    badge: { alignItems: 'center', gap: 1, marginBottom: 4 },
    badgeText: { color: t.accentText, fontSize: 13, fontWeight: '800' },
    badgeSub: { color: t.textDim, fontSize: 12, fontWeight: '600', textAlign: 'center' },
    btn: {
      minHeight: 44,
      alignSelf: 'stretch',
      flexDirection: 'row',
      gap: 6,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: t.r.pill,
      borderWidth: t.edge(1),
      borderColor: 'transparent',
    },
    btnBuy: { backgroundColor: t.accent },
    btnOn: { backgroundColor: t.primarySoft },
    btnSoft: { borderColor: t.border, backgroundColor: t.surface2 },
    btnText: { fontSize: 15, fontWeight: '800' },
    price: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
    priceText: { color: t.text, ...t.type.num, fontSize: 15 },
    bar: { height: 6, borderRadius: t.r.pill, backgroundColor: t.surface2, overflow: 'hidden' },
    barFill: { height: 6, backgroundColor: t.primary },
    status: { color: t.textDim, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  });
