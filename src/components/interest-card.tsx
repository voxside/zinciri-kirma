// İlgi alanı kartı: haftalık hedef, haftalık zincir, "Neler Yaptım?" ve "Neler Yapabilirim?".

import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import type { InterestWeek } from '@/hooks/use-interests';
import type { Pet } from '@/hooks/use-pets';
import { formatLongDate } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { usePetGrid } from '@/pixel/pixel-ring';
import { PixelSprite } from '@/pixel/pixel-sprite';
import { MOOD_LABEL } from '@/shared/pets';
import { formatMinutes, nextWeek, weekStreak } from '@/shared/interests';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { InterestItem } from '@/types/models';
import { CheckIcon, CloseIcon, PencilIcon, PlusIcon } from './icons';
import { sealColor, TimeButtons, WeekBar, WeekChain } from './interest-parts';

const PREVIEW = 3;

export function InterestCard({ data, pet, onEdit }: { data: InterestWeek; pet?: Pet; onEdit: () => void }) {
  const { interest, week } = data;
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const today = useAppStore((s) => s.today);
  const sessions = useAppStore((s) => s.interestSessions);
  const items = useAppStore((s) => s.interestItems);
  const deleteSession = useAppStore((s) => s.deleteInterestSession);
  const [showSessions, setShowSessions] = useState(false);

  const mine = items.filter((x) => x.interestId === interest.id && !x.deletedAt);
  const done = mine
    .filter((x) => x.kind === 'done')
    .sort((a, b) => (b.doneOn ?? '').localeCompare(a.doneOn ?? '') || b.updatedAt.localeCompare(a.updatedAt));
  const ideas = mine.filter((x) => x.kind === 'idea');
  const thisWeek = sessions
    .filter((x) => x.interestId === interest.id && !x.deletedAt && x.day >= week.week && x.day < nextWeek(week.week))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const streak = weekStreak(interest, sessions, today);

  return (
    <View
      style={[
        styles.card,
        week.state === 'sealed' && { borderColor: sealColor(t) },
        week.risky && { borderColor: t.accent },
      ]}>
      <View style={styles.head}>
        {pet ? <CardPet pet={pet} /> : null}
        <View style={{ flex: 1 }}>
          {interest.category ? <Text style={styles.category}>{interest.category}</Text> : null}
          <Text style={styles.name}>{interest.name}</Text>
        </View>
        <Pressable onPress={onEdit} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${interest.name}: düzenle`} style={styles.icon}>
          <PencilIcon size={18} color={t.textDim} />
        </Pressable>
      </View>

      <WeekBar interest={interest} week={week} />
      {week.risky ? (
        <Text style={styles.riskNote}>Haftanın sonuna az kaldı. Pazar 23:59’a kadar tamamlarsan halka kırılmaz.</Text>
      ) : null}
      <TimeButtons interest={interest} />

      <View style={{ gap: 4 }}>
        <WeekChain interest={interest} />
        <View style={styles.between}>
          <Text style={styles.meta}>{streak > 0 ? `${streak} haftalık seri` : 'Son 8 hafta'}</Text>
          {thisWeek.length > 0 ? (
            <Pressable onPress={() => setShowSessions((v) => !v)} hitSlop={10} accessibilityRole="button">
              <Text style={styles.link}>{showSessions ? 'Kayıtları gizle' : `Bu haftanın kayıtları (${thisWeek.length})`}</Text>
            </Pressable>
          ) : null}
        </View>
        {showSessions
          ? thisWeek.map((x) => (
              <View key={x.id} style={styles.session}>
                <Text style={[styles.meta, { flex: 1 }]}>
                  {formatLongDate(x.day)} · {formatMinutes(x.minutes)}
                </Text>
                <Pressable
                  onPress={() => {
                    haptic.tap();
                    deleteSession(x.id);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatMinutes(x.minutes)} kaydını sil`}
                  style={styles.icon}>
                  <CloseIcon size={14} color={t.danger} />
                </Pressable>
              </View>
            ))
          : null}
      </View>

      <Items title="Neler Yaptım?" kind="done" interestId={interest.id} items={done} placeholder="Ürettiğin, öğrendiğin bir şey ekle" empty="Henüz kayıt yok. Bitirdiğin ilk şeyi yaz." />
      {interest.vision ? <Text style={styles.vision}>{interest.vision}</Text> : null}
      <Items title="Neler Yapabilirim?" kind="idea" interestId={interest.id} items={ideas} placeholder="Yeni fikir ya da sonraki aşama" empty="Fikir havuzu boş." />
    </View>
  );
}

function CardPet({ pet }: { pet: Pet }) {
  const grid = usePetGrid(pet);
  return (
    <View accessibilityLabel={`${pet.label}, ${MOOD_LABEL[pet.mood]}`} style={{ marginRight: S.sm }}>
      <PixelSprite grid={grid} size={3} />
    </View>
  );
}

function Items({
  title,
  kind,
  interestId,
  items,
  placeholder,
  empty,
}: {
  title: string;
  kind: InterestItem['kind'];
  interestId: string;
  items: InterestItem[];
  placeholder: string;
  empty: string;
}) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const add = useAppStore((s) => s.addInterestItem);
  const setKind = useAppStore((s) => s.setInterestItemKind);
  const remove = useAppStore((s) => s.deleteInterestItem);
  const [text, setText] = useState('');
  const [all, setAll] = useState(false);
  const submit = () => {
    if (!text.trim()) return;
    haptic.complete();
    add(interestId, kind, text);
    setText('');
  };

  return (
    <View style={styles.block}>
      <View style={styles.between}>
        <Text style={styles.blockTitle}>{title}</Text>
        {items.length > PREVIEW ? (
          <Pressable onPress={() => setAll((v) => !v)} hitSlop={10} accessibilityRole="button">
            <Text style={styles.link}>{all ? 'Daralt' : `Tümü (${items.length})`}</Text>
          </Pressable>
        ) : null}
      </View>
      {items.length === 0 ? <Text style={styles.meta}>{empty}</Text> : null}
      {(all ? items : items.slice(0, PREVIEW)).map((x) => (
        <View key={x.id} style={styles.item}>
          <Pressable
            onPress={() => {
              haptic.complete();
              setKind(x.id, kind === 'done' ? 'idea' : 'done');
            }}
            hitSlop={8}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: kind === 'done' }}
            accessibilityLabel={kind === 'done' ? `${x.text}: fikirlere geri al` : `${x.text}: yaptım olarak işaretle`}
            style={[styles.check, kind === 'done' && { backgroundColor: sealColor(t), borderColor: sealColor(t) }]}>
            {kind === 'done' ? <CheckIcon size={12} color={t.mode === 'day' ? '#FFFFFF' : '#04191C'} /> : null}
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.itemText}>{x.text}</Text>
            {x.doneOn ? <Text style={styles.small}>{formatLongDate(x.doneOn)}</Text> : null}
          </View>
          <Pressable
            onPress={() => {
              haptic.tap();
              remove(x.id);
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`${x.text}: sil`}
            style={styles.icon}>
            <CloseIcon size={13} color={t.textFaint} />
          </Pressable>
        </View>
      ))}
      <View style={styles.addRow}>
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={submit}
          maxLength={300}
          returnKeyType="done"
          placeholder={placeholder}
          placeholderTextColor={t.textFaint}
          accessibilityLabel={`${title} — yeni kayıt`}
          style={styles.input}
        />
        <Pressable
          onPress={submit}
          disabled={!text.trim()}
          accessibilityRole="button"
          accessibilityLabel={`${title} — ekle`}
          style={[styles.addBtn, !text.trim() && { opacity: 0.4 }]}>
          <PlusIcon size={18} color={t.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: { gap: S.md, padding: S.lg, borderRadius: t.r.lg, backgroundColor: t.surface, borderWidth: t.edge(1.5), borderColor: t.border, ...t.panel() },
    head: { flexDirection: 'row', alignItems: 'flex-start', gap: S.sm },
    category: { color: t.textDim, fontSize: 13, fontWeight: '700' },
    name: { color: t.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.2 },
    icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    riskNote: { color: t.text, fontSize: 13, lineHeight: 18, backgroundColor: t.accent + '22', padding: S.sm, borderRadius: t.r.sm, overflow: 'hidden' },
    between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.sm },
    meta: { color: t.textDim, fontSize: 13, lineHeight: 18 },
    small: { color: t.textDim, fontSize: 12 },
    link: { color: t.primary, fontSize: 13, fontWeight: '700' },
    session: { flexDirection: 'row', alignItems: 'center' },
    block: { gap: S.sm, paddingTop: S.md, borderTopWidth: t.edge(1), borderTopColor: t.border },
    blockTitle: { color: t.text, fontSize: 15, fontWeight: '800' },
    vision: { color: t.textDim, fontSize: 14, lineHeight: 20, fontStyle: 'italic' },
    item: { flexDirection: 'row', alignItems: 'flex-start', gap: S.sm },
    check: { width: 22, height: 22, marginTop: 2, borderRadius: t.round(11), borderWidth: t.edge(2), borderColor: t.textFaint, alignItems: 'center', justifyContent: 'center' },
    itemText: { color: t.text, fontSize: 15, lineHeight: 21 },
    addRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    input: {
      flex: 1,
      minWidth: 0,
      minHeight: 44,
      backgroundColor: t.bg,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      color: t.text,
      fontSize: 16,
      paddingHorizontal: S.md,
    },
    addBtn: { width: 44, height: 44, borderRadius: t.round(22), backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', ...t.raised(t.accentDeep) },
  });
