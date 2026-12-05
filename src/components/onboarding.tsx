// İlk kurulum: yeni hesap ilk girişte karşılama → (ad) → uyanma saati → uyuma saati → ilk rutin → ilk görev → zincir
// kuralı adımlarından geçer. Rutin ve görev en sonda, onaylayınca eklenir (geri dönüp değiştirince çift kayıt olmaz).
// Bitince "setupDone" kaydedilir ve hesapla eşitlenir; bir daha gösterilmez. Hangi adımların gerektiği:
// src/shared/onboarding.ts

import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { SlideInLeft, SlideInRight, SlideOutLeft, SlideOutRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { BaseKor } from '@/glass/wardrobe';
import { SeaCreature } from '@/glass/sea-art';
import { haptic } from '@/lib/haptics';
import { CHAIN_RULE_TEXT, type OnboardStep } from '@/shared/onboarding';
import { type QuickPick, ROUTINE_PICKS, TASK_PICKS } from '@/shared/quick-picks';
import { NAME_MAX } from '@/shared/settings';
import { useAppStore } from '@/store/app-store';
import { setPrefs, usePrefs } from '@/store/settings-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import { NightScene, PillButton, ProgressTop, Subtitle, TimeWheel, TwoTone } from './onboard-ui';
import { QuickPicks } from './quick-picks';

const FISH = { species: 'tilki', variant: 0 } as const;

export function Onboarding({ steps }: { steps: OnboardStep[] }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const prefs = usePrefs();
  const addRule = useAppStore((s) => s.addRule);
  const addTask = useAppStore((s) => s.addTask);

  const [i, setI] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [name, setName] = useState(prefs.name);
  const [wake, setWake] = useState(prefs.wakeTime);
  const [sleep, setSleep] = useState(prefs.sleepTime);
  const [routine, setRoutine] = useState('');
  const [routinePick, setRoutinePick] = useState<QuickPick | null>(null);
  const [task, setTask] = useState('');
  const [taskPick, setTaskPick] = useState<QuickPick | null>(null);

  const step = steps[Math.min(i, steps.length - 1)];
  const last = i >= steps.length - 1;

  const finish = () => {
    haptic.complete();
    const r = routine.trim();
    const k = task.trim();
    if (steps.includes('routine') && r) {
      addRule({ category: 'todo', title: r, intervalDays: 1, estMinutes: routinePick?.title === r ? routinePick.minutes : undefined, energyRequired: 'low' });
    }
    if (steps.includes('task') && k) {
      addTask({ category: taskPick?.title === k && taskPick.list === 'call' ? 'call' : 'todo', title: k });
    }
    setPrefs({
      ...(steps.includes('name') ? { name: name.trim().slice(0, NAME_MAX) } : {}),
      ...(steps.includes('wake') ? { wakeTime: wake, sleepTime: sleep, setupDone: true, introDone: true } : {}),
    });
  };
  const next = () => {
    if (last) return finish();
    setDir(1);
    setI((n) => n + 1);
  };
  const back = i > 0 ? () => (setDir(-1), setI((n) => n - 1)) : undefined;

  const can: Record<OnboardStep, boolean> = {
    welcome: true,
    name: name.trim().length > 0,
    wake: true,
    sleep: wake !== sleep,
    routine: routine.trim().length > 0,
    task: task.trim().length > 0,
    rule: true,
  };
  const button: Record<OnboardStep, string> = {
    welcome: 'Hadi başlayalım',
    name: last ? 'Kaydet' : 'Devam Et',
    wake: 'Devam Et',
    sleep: 'Devam Et',
    routine: 'Devam Et',
    task: 'Devam Et',
    rule: 'Anladım, başlayalım',
  };

  const body = (() => {
    switch (step) {
      case 'welcome':
        return (
          <>
            <TwoTone center lead="Bugünü planlayarak" rest=" başlayalım" />
            <Subtitle center>{`${prefs.name || name ? `Merhaba ${(prefs.name || name).trim()}! ` : ''}Birkaç kısa adımda gününü kuralım: uyku saatlerin, ilk rutinin ve ilk görevin.`}</Subtitle>
            <NightScene height={300}>
              <View style={styles.hero}>
                <BaseKor mood="joy" size={140} />
              </View>
            </NightScene>
          </>
        );
      case 'name':
        return (
          <>
            <TwoTone lead="Sana nasıl" rest=" seslenelim?" />
            <Subtitle>Adın ana ekranda ve koçun mesajlarında görünür.</Subtitle>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Adın"
              placeholderTextColor={t.textFaint}
              autoFocus
              autoCapitalize="words"
              autoComplete="name"
              maxLength={NAME_MAX}
              returnKeyType="next"
              onSubmitEditing={() => can.name && next()}
              style={styles.input}
            />
          </>
        );
      case 'wake':
        return (
          <>
            <TwoTone lead="Bugün kaçta" rest=" uyandın?" />
            <Subtitle>Canlıların her sabah bu saatte uyanıp sana “Günaydın” der.</Subtitle>
            <View style={styles.center}>
              <TimeWheel value={wake} onChange={setWake} />
            </View>
          </>
        );
      case 'sleep':
        return (
          <>
            <TwoTone lead="Kaçta" rest=" uyumayı planlıyorsun?" />
            <Subtitle>Bu saatte su dünyasında herkes uykuya geçer. Saatleri sonra Ayarlar’dan değiştirebilirsin.</Subtitle>
            <View style={styles.center}>
              <TimeWheel value={sleep} onChange={setSleep} />
            </View>
            {wake === sleep ? <Text style={styles.warn}>Uyuma saati uyanma saatiyle aynı olamaz.</Text> : null}
          </>
        );
      case 'routine':
        return (
          <>
            <TwoTone lead="İlk rutinini" rest=" oluştur" />
            <Subtitle>Her gün tekrar eden küçük bir alışkanlık. Kendin yaz ya da birini seç.</Subtitle>
            <TextInput
              value={routine}
              onChangeText={setRoutine}
              placeholder="Örn. Sabah 10 dk esneme"
              placeholderTextColor={t.textFaint}
              returnKeyType="next"
              onSubmitEditing={() => can.routine && next()}
              style={styles.input}
            />
            <View style={styles.picks}>
              <QuickPicks
                large
                picks={ROUTINE_PICKS}
                selected={routine.trim()}
                onPick={(p) => {
                  setRoutine(p.title);
                  setRoutinePick(p);
                }}
              />
            </View>
          </>
        );
      case 'task':
        return (
          <>
            <TwoTone lead="Bugün için" rest=" tamamlamak istediğin bir görev seç" />
            <Subtitle>
              {taskPick?.list === 'call' && taskPick.title === task.trim()
                ? 'Görev › Aranacak listesine eklenir.'
                : 'Tek seferlik bir iş; Görev › Yapılacak listesine eklenir.'}
            </Subtitle>
            <TextInput
              value={task}
              onChangeText={setTask}
              placeholder="Örn. Faturayı öde"
              placeholderTextColor={t.textFaint}
              returnKeyType="next"
              onSubmitEditing={() => can.task && next()}
              style={styles.input}
            />
            <View style={styles.picks}>
              <QuickPicks
                large
                picks={TASK_PICKS}
                selected={task.trim()}
                onPick={(p) => {
                  setTask(p.title);
                  setTaskPick(p);
                }}
              />
            </View>
          </>
        );
      case 'rule':
        return (
          <>
            <TwoTone lead="Zinciri" rest=" kırma!" />
            <View style={styles.compare}>
              <Tank level={0.78} caption="Görevler bitti" tone={t.primary}>
                <BaseKor mood="joy" size={70} />
                <View style={styles.fish}>
                  <SeaCreature kind={FISH} mood="joy" size={34} />
                </View>
              </Tank>
              <Tank level={0.2} caption="Zincir kırıldı" tone={t.danger} broken>
                <BaseKor mood="sad" size={70} />
                <View style={styles.fish}>
                  <SeaCreature kind={FISH} mood="worried" face="tired" size={34} />
                </View>
              </Tank>
            </View>
            {CHAIN_RULE_TEXT.map((p) => (
              <Text key={p} style={styles.rule}>
                {p}
              </Text>
            ))}
          </>
        );
    }
  })();

  return (
    <View style={[styles.screen, { paddingTop: insets.top + S.md, paddingBottom: insets.bottom + S.lg }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.inner}>
          <ProgressTop value={(i + 1) / steps.length} onBack={back} />
        </View>
        <View style={styles.flex}>
          <Animated.View
            key={step}
            entering={(dir > 0 ? SlideInRight : SlideInLeft).duration(280)}
            exiting={(dir > 0 ? SlideOutLeft : SlideOutRight).duration(220)}
            style={StyleSheet.absoluteFill}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.inner, styles.body]}>
              {body}
            </ScrollView>
          </Animated.View>
        </View>
        <View style={[styles.inner, styles.actions]}>
          <PillButton label={button[step]} onPress={next} disabled={!can[step]} />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Zincir kuralı görseli: su dolu / su çekilmiş hazne. */
function Tank({ level, caption, tone, broken, children }: { level: number; caption: string; tone: string; broken?: boolean; children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.tankWrap}>
      <View style={[styles.tank, { borderColor: tone }]}>
        <View style={[styles.water, { height: `${Math.round(level * 100)}%` }]} />
        <View style={[styles.tankArt, broken && styles.tankArtLow]}>{children}</View>
      </View>
      <Text style={[styles.tankCaption, { color: tone }]}>{caption}</Text>
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.bg },
    flex: { flex: 1 },
    inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: S.xl },
    body: { paddingTop: S.xl, paddingBottom: S.xl },
    actions: { paddingTop: S.md },
    center: { alignItems: 'center', marginTop: S.xxl },
    hero: { marginBottom: 40 },
    input: {
      marginTop: S.xl,
      minHeight: 56,
      paddingHorizontal: S.lg,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      backgroundColor: t.surface,
      color: t.text,
      fontSize: 17,
      fontWeight: '600',
    },
    picks: { marginTop: S.lg },
    warn: { color: t.danger, fontSize: 14, fontWeight: '700', textAlign: 'center', marginTop: S.md },
    compare: { flexDirection: 'row', gap: S.md, marginTop: S.xl, marginBottom: S.lg },
    tankWrap: { flex: 1, alignItems: 'center', gap: S.sm },
    tank: {
      width: '100%',
      aspectRatio: 1,
      maxWidth: 170,
      borderRadius: t.r.pill,
      borderWidth: t.edge(3),
      overflow: 'hidden',
      backgroundColor: t.surface,
      justifyContent: 'flex-end',
    },
    water: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(56,189,248,0.38)' },
    tankArt: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    tankArtLow: { justifyContent: 'flex-end', paddingBottom: S.sm },
    fish: { position: 'absolute', right: '14%', bottom: '22%' },
    tankCaption: { fontSize: 14, fontWeight: '800' },
    rule: { color: t.textDim, fontSize: 16, lineHeight: 23, fontWeight: '500', marginTop: S.sm },
  });
