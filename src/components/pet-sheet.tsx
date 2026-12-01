// Pet paneli: ilgi alanının adı, haftalık/günlük durumu, koç notu ve hızlı süre ekleme.
// Not kurallardan anında üretilir; istenirse AI Koç'tan o alana özel kısa öneri alınır (günlük haktan 1 düşer).

import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import type { Pet } from '@/hooks/use-pets';
import { askCoach, loadReports, useCoach } from '@/lib/coach';
import { dayKey } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { PetArt } from '@/glass/creatures';
import { formatMinutes, weekProgress, weekStart } from '@/shared/interests';
import { MOOD_LABEL, NUDGE_TAG, nudgeQuestion, SPECIES, SPECIES_LABEL, todayShare } from '@/shared/pets';
import { useAppStore } from '@/store/app-store';
import { choosePet } from '@/store/settings-store';
import { useStyles } from '@/theme/theme-context';
import { Btn, TimeButtons, WeekBar } from './interest-parts';
import { Chip } from './pickers';
import { SheetHeader, sheetTop } from './sheet-ui';

export function PetSheet({ pets, openId, onOpen, onClose }: { pets: Pet[]; openId: string; onOpen: (id: string) => void; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const pet = pets.find((p) => p.interest.id === openId);
  if (!pet) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.flex}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat" />
        <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.lg }]}>
          <SheetHeader title={pet.interest.name} onClose={onClose} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {pets.length > 1 ? (
              <View style={styles.team}>
                {pets.map((p) => (
                  <TeamPet key={p.interest.id} pet={p} on={p.interest.id === openId} onPress={() => onOpen(p.interest.id)} />
                ))}
              </View>
            ) : null}
            <PetBody key={pet.interest.id} pet={pet} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function TeamPet({ pet, on, onPress }: { pet: Pet; on: boolean; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${pet.label}, ${pet.interest.name}`}
      style={[styles.teamPet, on && styles.teamOn]}>
      <PetArt pet={pet} px={3} />
    </Pressable>
  );
}

function PetBody({ pet }: { pet: Pet }) {
  const styles = useStyles(makeStyles);
  const [choosing, setChoosing] = useState(false);
  const today = useAppStore((s) => s.today);
  const sessions = useAppStore((s) => s.interestSessions);
  const week = weekProgress(pet.interest, sessions, weekStart(today), today);
  const share = todayShare(pet.input);

  return (
    <View style={{ gap: S.lg }}>
      <View style={styles.hero}>
        <PetArt pet={pet} px={6} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.mood}>
            {pet.label} · {MOOD_LABEL[pet.mood]}
          </Text>
          <Text style={styles.meta}>
            Bugün {formatMinutes(pet.input.minutesToday)}
            {share > 0 ? ` · haftaya yetişmek için günde ~${formatMinutes(share)}` : ''}
          </Text>
        </View>
      </View>

      <WeekBar interest={pet.interest} week={week} />

      <View style={[styles.note, pet.help && styles.noteHot]}>
        <Text style={styles.noteTitle}>Koç notu</Text>
        <Text style={styles.noteText}>{pet.note}</Text>
        <CoachTip pet={pet} />
      </View>

      <TimeButtons interest={pet.interest} />

      {choosing ? (
        <View style={styles.chips}>
          {SPECIES.map((s) => (
            <Chip
              key={s}
              label={SPECIES_LABEL[s]}
              active={s === pet.kind.species}
              onPress={() => {
                haptic.tap();
                choosePet(pet.interest.id, s);
                setChoosing(false);
              }}
            />
          ))}
        </View>
      ) : (
        <Pressable onPress={() => setChoosing(true)} hitSlop={10} accessibilityRole="button" style={{ alignSelf: 'flex-start' }}>
          <Text style={styles.link}>Başka hayvan seç</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Gerçek koçtan kısa öneri: yalnızca istenince. Bugün alınmış öneri varsa onu gösterir. */
function CoachTip({ pet }: { pet: Pet }) {
  const styles = useStyles(makeStyles);
  const reports = useCoach((s) => s.reports);
  const busy = useCoach((s) => s.busy);
  const error = useCoach((s) => s.error);
  const remaining = useCoach((s) => s.remaining);
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    void loadReports();
  }, []);
  const tip = reports.find(
    (r) => r.interestId === pet.interest.id && r.question?.startsWith(NUDGE_TAG) && dayKey(new Date(r.createdAt)) === dayKey(),
  );

  return (
    <View style={{ gap: S.sm }}>
      {tip ? (
        <Text style={styles.tip} selectable>
          {tip.text}
        </Text>
      ) : null}
      {asked && error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Btn
        label={asked && busy ? 'Koç düşünüyor…' : tip ? 'Yeni öneri al' : 'Koçtan bu alana öneri al'}
        hint="Günlük koç hakkından 1 kullanır"
        disabled={!!busy}
        onPress={() => {
          setAsked(true);
          void askCoach('ask', { interestId: pet.interest.id, question: nudgeQuestion(pet.input) });
        }}
      />
      <Text style={styles.small}>1 koç hakkı kullanır{remaining !== null ? ` · bugün ${remaining} kaldı` : ''}</Text>
    </View>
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
    content: { gap: S.lg, paddingBottom: S.sm },
    team: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    teamPet: { padding: 5, borderWidth: t.edge(2), borderColor: t.border, backgroundColor: t.surface, borderRadius: t.r.sm, ...t.panel() },
    teamOn: { borderColor: t.primary, backgroundColor: t.primarySoft },
    hero: { flexDirection: 'row', alignItems: 'center', gap: S.lg },
    mood: { color: t.text, fontWeight: '800', fontSize: 20 },
    meta: { color: t.textDim, fontSize: 14, lineHeight: 20 },
    note: { gap: S.sm, padding: S.md, borderWidth: t.edge(2), borderColor: t.border, borderRadius: t.r.md, backgroundColor: t.surface, ...t.panel() },
    noteHot: { borderColor: t.accent },
    noteTitle: { color: t.textDim, fontWeight: '800', fontSize: 14 },
    noteText: { color: t.text, fontSize: 16, lineHeight: 23 },
    tip: { color: t.text, fontSize: 15, lineHeight: 22, paddingLeft: S.md, borderLeftWidth: t.edge(3), borderLeftColor: t.primary },
    error: { color: t.danger, fontSize: 14, lineHeight: 19 },
    small: { color: t.textDim, fontSize: 13 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    link: { color: t.primary, fontSize: 14, fontWeight: '700' },
  });
