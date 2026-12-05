// Yaratıcı Mod paneli (Zaman Test Paneli'nin içinde): bütün figürler, sahne durumları ve sanal değerler.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { CompanionArt, Halo, ItemArt, KorArt, RingFrame } from '@/glass/wardrobe';
import { PetArt } from '@/glass/creatures';
import { WaterSprite } from '@/glass/sea-art';
import { useGame } from '@/hooks/use-game';
import { useLoadout } from '@/hooks/use-market';
import { useCharacters } from '@/lib/characters';
import { playBreak, setCreative, useCreativeState } from '@/lib/creative';
import { haptic } from '@/lib/haptics';
import { BASE_FIGURES, MAIN_CATS, TAG_LABEL } from '@/shared/figures';
import type { CatMood } from '@/shared/game';
import { type MarketItem, type Slot, SLOT_LABEL } from '@/shared/market';
import type { Species } from '@/shared/pets';
import { useStyles } from '@/theme/theme-context';
import { Chip, MinuteInput } from './pickers';
import { synergyText, x } from './team-picker';
import { Segmented } from './ui';

const PLACE: Record<Slot, string> = {
  character: 'Halkanın ortasında, ana figürün yerinde',
  accessory: 'Ana karakterin üstünde',
  companion: 'Halkanın sol üst kenarında süzülür',
  frame: 'Halkanın arkasında ışık',
  confetti: 'Görev bitince saçılır',
  glow: 'Ana figürün arkasında hale',
  prestige: 'Market başlığında sayaç',
};
const SLOTS: Slot[] = ['character', 'companion', 'accessory', 'frame', 'confetti', 'glow'];
const MOODS: { value: CatMood | 'auto'; label: string }[] = [
  { value: 'auto', label: 'Gerçek' },
  { value: 'sad', label: 'Üzgün' },
  { value: 'calm', label: 'Sakin' },
  { value: 'happy', label: 'Mutlu' },
  { value: 'joy', label: 'Sevinç' },
];

interface Info {
  name: string;
  mult?: number;
  tag?: string;
  place: string;
}

export function CreativePanel({ onShow, onExit }: { onShow: () => void; onExit: () => void }) {
  const styles = useStyles(makeStyles);
  const c = useCreativeState();
  const items = useCharacters((s) => s.items);
  const game = useGame();
  const loadout = useLoadout();
  const [info, setInfo] = useState<Info>({ name: MAIN_CATS.find((m) => m.id === c.cat)?.name ?? 'Kor', mult: 1, place: PLACE.character });

  const wear = (item: MarketItem) => {
    // En güncel durumdan: art arda dokunuşlar birbirini ezmesin.
    const { worn } = useCreativeState.getState();
    const on = worn[item.slot] === item.id;
    setCreative({ worn: { ...worn, [item.slot]: on ? '' : item.id } });
    setInfo({ name: item.name, mult: item.mult, tag: item.tag, place: on ? 'Çıkarıldı' : PLACE[item.slot] });
  };
  const place = (id: string) => {
    const f = BASE_FIGURES.find((b) => b.id === id);
    if (!f) return;
    const now = useCreativeState.getState().placed;
    const on = now.includes(id);
    const placed = on ? now.filter((p) => p !== id) : [...now, id];
    setCreative({ placed });
    const at = placed.indexOf(id);
    setInfo({ name: f.name, mult: 1, tag: f.tag, place: on ? 'Çıkarıldı' : at < 2 ? `Ana figürün ${at ? 'sağında' : 'solunda'}` : at < 4 ? `Ana figürün ${at % 2 ? 'sağ' : 'sol'} üstünde` : 'Halkada yer dolu (en çok 4)' });
  };

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Text style={styles.title}>Yaratıcı Mod</Text>
        <Text style={styles.safe}>Gerçek hesabın korunuyor</Text>
      </View>

      <View style={styles.stage} accessible accessibilityLabel={`Önizleme: ${info.name}`}>
        <View style={styles.art}>
          {loadout.frame ? <RingFrame id={loadout.frame.id} size={128} style={styles.center} /> : null}
          {loadout.glow ? (
            <View style={styles.center}>
              <Halo size={116} />
            </View>
          ) : null}
          <View>{c.chain === 'kirik' ? <Text style={styles.dim}>Boş</Text> : <KorArt mood={c.mood ?? 'happy'} size={84} />}</View>
          {loadout.companion ? (
            <View style={styles.buddy}>
              <CompanionArt item={loadout.companion} size={38} mood={c.mood ?? 'happy'} />
            </View>
          ) : null}
        </View>
        <View style={styles.info}>
          <Text style={styles.name}>{info.name}</Text>
          {info.mult ? <Text style={styles.badge}>{x(info.mult)} Kazanç</Text> : null}
          {info.tag ? <Text style={styles.dim}>{synergyText(info.tag)}</Text> : null}
          <Text style={styles.dim}>{info.place}</Text>
          <Text style={styles.dim}>Sahne toplamı: {x(game.figure.mult)}</Text>
        </View>
      </View>
      <Action label="Sahnede gör" onPress={onShow} primary />

      <Label text="Ana karakter" />
      <View style={styles.grid}>
        {MAIN_CATS.map((m) => (
          <Cell
            key={m.id}
            name={m.name}
            sub="1,0x"
            on={c.cat === m.id}
            onPress={() => {
              setCreative({ cat: m.id });
              setInfo({ name: m.name, mult: 1, place: PLACE.character });
            }}>
            <WaterSprite mood="happy" size={46} girl={m.sex === 'kiz'} />
          </Cell>
        ))}
      </View>

      <Label text="Temel figürler" />
      <View style={styles.grid}>
        {BASE_FIGURES.map((f) => (
          <Cell key={f.id} name={f.name} sub={TAG_LABEL[f.tag]} on={c.placed.includes(f.id)} onPress={() => place(f.id)}>
            <PetArt pet={{ kind: { species: f.tag as Species, variant: 0 }, mood: 'happy' }} px={3.4} />
          </Cell>
        ))}
      </View>

      {SLOTS.map((slot) => {
        const list = items.filter((i) => i.slot === slot);
        return list.length ? (
          <View key={slot} style={{ gap: S.sm }}>
            <Label text={SLOT_LABEL[slot]} />
            <View style={styles.grid}>
              {list.map((i) => (
                <Cell key={i.id} name={i.name} sub={[i.mult && x(i.mult), i.tag && TAG_LABEL[i.tag]].filter(Boolean).join(' · ')} on={c.worn[slot] === i.id} onPress={() => wear(i)}>
                  <ItemArt item={i} size={46} />
                </Cell>
              ))}
            </View>
          </View>
        ) : null;
      })}

      <Label text="Zincir" />
      <View style={styles.row}>
        <Chip label="Sağlam" active={c.chain === 'saglam'} onPress={() => setCreative({ chain: 'saglam', breaking: false })} />
        <Chip label="Kırık ve çatlak" active={c.chain === 'kirik'} onPress={() => setCreative({ chain: 'kirik', breaking: false, shot: c.shot || 1 })} />
      </View>
      <Action
        label="Kırılmayı ve düşüşü oynat"
        onPress={() => {
          onShow();
          playBreak();
        }}
      />

      <Label text="Ruh hali" />
      <Segmented value={c.mood ?? 'auto'} onChange={(v) => setCreative({ mood: v === 'auto' ? null : v })} options={MOODS.map((m) => ({ ...m, color: '#2DD4BF' }))} />

      <Label text="Sanal değerler" />
      <View style={styles.row}>
        <Text style={styles.dim}>Halka</Text>
        <MinuteInput value={c.coins || undefined} onChange={(v) => setCreative({ coins: v ?? 0 })} max={9999} label="Sanal Halka" unit="" />
        <Text style={styles.dim}>Seviye</Text>
        <MinuteInput value={c.level} onChange={(v) => setCreative({ level: v ?? 1 })} max={99} label="Sanal seviye" unit="" />
      </View>

      <Action label="Yaratıcı moddan çık" onPress={onExit} />
    </View>
  );
}

function Label({ text }: { text: string }) {
  const styles = useStyles(makeStyles);
  return <Text style={styles.label}>{text}</Text>;
}

function Action({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="button"
      style={({ pressed }) => [styles.action, primary && styles.primary, pressed && { opacity: 0.75 }]}>
      <Text style={[styles.actionText, primary && styles.primaryText]}>{label}</Text>
    </Pressable>
  );
}

function Cell({ name, sub, on, onPress, children }: { name: string; sub?: string; on: boolean; onPress: () => void; children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="button"
      aria-pressed={on}
      accessibilityLabel={[name, sub, on ? 'sahnede' : ''].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.cell, on && styles.on, pressed && { opacity: 0.75 }]}>
      <View style={styles.cellArt}>{children}</View>
      <Text style={styles.cellName} numberOfLines={1}>
        {name}
      </Text>
      {sub ? (
        <Text style={styles.cellSub} numberOfLines={2}>
          {sub}
        </Text>
      ) : null}
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    box: { gap: S.sm, padding: S.md, borderRadius: t.r.lg, borderWidth: t.edge(1), borderColor: t.primary, backgroundColor: t.well },
    head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: S.sm },
    title: { color: t.text, ...t.type.heading },
    safe: { color: t.primary, fontSize: 13, fontWeight: '800' },
    stage: { flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.sm, borderRadius: t.r.md, backgroundColor: t.surface, borderWidth: t.edge(1), borderColor: t.border },
    art: { width: 132, height: 132, alignItems: 'center', justifyContent: 'center' },
    center: { position: 'absolute' },
    buddy: { position: 'absolute', left: 2, top: 4 },
    info: { flex: 1, minWidth: 0, gap: 3 },
    name: { color: t.text, fontSize: 18, fontWeight: '800' },
    badge: { color: t.accentText, fontSize: 14, fontWeight: '800' },
    dim: { color: t.textDim, fontSize: 13, lineHeight: 18, fontWeight: '600' },
    label: { color: t.text, fontSize: 14, fontWeight: '800', marginTop: 4 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    cell: { flexGrow: 1, flexBasis: 84, maxWidth: 130, alignItems: 'center', gap: 2, padding: 6, borderRadius: t.r.sm, borderWidth: t.edge(1), borderColor: t.border, backgroundColor: t.surface },
    on: { borderColor: t.primary, backgroundColor: t.primarySoft },
    cellArt: { height: 50, justifyContent: 'center' },
    cellName: { color: t.text, fontSize: 13, fontWeight: '800', maxWidth: '100%' },
    cellSub: { color: t.textDim, fontSize: 12, textAlign: 'center' },
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm },
    action: { minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S.md, borderRadius: t.r.md, borderWidth: t.edge(1), borderColor: t.border, backgroundColor: t.surface },
    primary: { backgroundColor: t.accent, borderColor: t.accent },
    actionText: { color: t.text, fontSize: 14, fontWeight: '800' },
    primaryText: { color: t.onAccent },
  });
