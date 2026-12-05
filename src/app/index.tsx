// Ana ekran: yalnızca zincir. Büyük halka + geriye uzanan geçmiş.
// Görev listesi alttaki çekmecede ("Şimdi bunu yap" şeridi → dokun → Bugün çekmecesi).

import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { BreakFx } from '@/components/break-fx';
import { BriefCard } from '@/components/brief-card';
import type { SceneProps } from '@/components/scene-types';
import { MarketSheet } from '@/components/market-sheet';
import { PetSheet } from '@/components/pet-sheet';
import { DayInspectSheet } from '@/components/day-inspect-sheet';
import { CapIcon, CheckIcon, FlameIcon, GearIcon } from '@/components/icons';
import { TaskSheet } from '@/components/task-sheet';
import { TodaySheet } from '@/components/today-sheet';
import { CategoryIcon, Fab } from '@/components/ui';
import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { useChainEmpty } from '@/components/repair-spot';
import { useToday } from '@/hooks/use-day';
import { useGame } from '@/hooks/use-game';
import { useLossPending } from '@/hooks/use-loss';
import { usePixelScene } from '@/hooks/use-pixel-scene';
import { SaveNotice } from '@/components/save-notice';
import { FlexNotice, GameIntro } from '@/components/home-notes';
import { Welcome } from '@/components/welcome';
import { useIntro } from '@/hooks/use-intro';
import { placedPets, urgentPet, usePets } from '@/hooks/use-pets';
import { useAppNow } from '@/lib/app-time';
import { computeDay } from '@/lib/chain';
import { useCreativeOn, useCreativeState } from '@/lib/creative';
import { classHours, useClassBlock } from '@/lib/classes';
import { haptic } from '@/lib/haptics';
import { isLate, rankNextTasks, upcomingPurchases } from '@/lib/order';
import { GlassScene } from '@/glass/glass-scene';
import { Hud } from '@/pixel/hud';
import { PixelScene } from '@/pixel/pixel-scene';
import { PetArt } from '@/glass/creatures';
import { chainStart } from '@/shared/day-plan';
import { catMood } from '@/shared/game';
import { petFacts } from '@/shared/pets';
import { isClassTask, useAppStore } from '@/store/app-store';
import { usePrefs } from '@/store/settings-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { Pet } from '@/hooks/use-pets';
import type { TaskFace } from '@/types/models';

export default function HomeScreen() {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const now = new Date(useAppNow());
  const { today, todayTasks, progress, streak, chainDays } = useToday();
  const firstDay = useAppStore((s) => chainStart(s.firstDay, s.chainDays));
  const rules = useAppStore((s) => s.rules);
  const allTasks = useAppStore((s) => s.tasks);
  const toggleTask = useAppStore((s) => s.toggleTask);
  const prefs = usePrefs();

  const [face, setFace] = useState<TaskFace>('front');
  const [drawer, setDrawer] = useState(false);
  const [inspect, setInspect] = useState<string | null>(null);
  const [petId, setPetId] = useState<string | null>(null);
  const glass = !usePixelScene();
  const pets = usePets();
  const urgent = urgentPet(pets);
  const empty = useChainEmpty();
  const game = useGame();
  const lossPending = useLossPending();
  // Kırılma başlarken halka öne döner: figürler ön yüzde durur, düşüşleri görünsün (arka yüzde yalnızca cam dökülürdü).
  if (lossPending && face !== 'front') setFace('front');
  const creative = useCreativeOn();
  const testMood = useCreativeState((s) => s.mood);
  const mood = empty ? null : creative && testMood ? testMood : catMood(progress.displayProgress, progress.targetPoints > 0, now.getHours());
  // Zincire yerleştirilen temel figürler, ilgi alanı petlerinden boş kalan yerlere oturur.
  const onStage = creative && game.placed.length ? [] : pets;
  const inside = empty ? [] : [...onStage, ...placedPets(lossPending ? game.before.placed : game.placed, onStage, mood ?? 'calm')];
  const openPet = (id: string) => (id.startsWith('f-') ? setMarket(true) : setPetId(id));
  const [market, setMarket] = useState(false);
  const openMarket = () => setMarket(true);
  const [addOpen, setAddOpen] = useState(false);
  const intro = useIntro();
  // + düğmesi alttaki uyarı ve görev şeridinin hemen üstünde durur
  const [dock, setDock] = useState(0);

  const backTasks = useMemo(() => todayTasks.filter((x) => x.face === 'back'), [todayTasks]);
  const backProgress = useMemo(() => computeDay(backTasks, false), [backTasks]);
  const alerts = useMemo(() => upcomingPurchases(allTasks, today).length, [allTasks, today]);

  const faceTasks = face === 'front' ? todayTasks.filter((x) => x.face === 'front') : backTasks;
  const next = rankNextTasks(faceTasks, rules, now)[0];
  const nextBlock = useClassBlock(next);
  const nextIsClass = !!next && isClassTask(next);
  const remaining = faceTasks.filter((x) => x.status === 'pending').length;

  const scene: SceneProps = {
    today,
    // Sıfırlamadan önceki halkalar çizilmez (kırılan günün kopuk halkası görünür).
    firstDay: game.cut && game.cut.day > firstDay ? (game.cut.source === 'test' ? today : game.cut.day) : firstDay,
    chainDays,
    streak: prefs.showStreak ? streak : 0,
    face,
    onFlip: () => setFace((f) => (f === 'front' ? 'back' : 'front')),
    onInspect: setInspect,
    front: { progress: progress.displayProgress, status: progress.status },
    back: { progress: backProgress.progress, status: backProgress.isFull ? 'full' : 'in_progress' },
    alerts,
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + S.sm }]}>
      <View style={(t.scenery || t.look === 'glass') && styles.hud}>
      {/* Seri: rakam yok — alevin parlaklığı serinin gücünü gösterir */}
      <View style={styles.topRow}>
        <Pressable
          onPress={() => {
            haptic.tap();
            router.navigate('/settings');
          }}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Ayarlar"
          style={({ pressed }) => [styles.gearBtn, pressed && { opacity: 0.6 }]}>
          <GearIcon size={24} color={t.textDim} />
        </Pressable>
        <Text style={styles.name} numberOfLines={1}>
          {prefs.name}
        </Text>
        <View style={styles.flameSlot}>
          {prefs.showStreak ? (
            <View
              accessibilityLabel={`${streak} günlük seri`}
              style={{ opacity: streak > 0 ? Math.min(1, 0.45 + streak * 0.08) : 0.25 }}>
              <FlameIcon size={26} color={streak > 0 ? t.accent : t.textFaint} />
            </View>
          ) : null}
        </View>
      </View>

      {intro.game ? <Hud onMarket={openMarket} /> : null}
      </View>
      {prefs.showBrief ? <BriefCard today={today} /> : null}
      {/* Oyunun açıldığı anda yalnızca onun notu; diğerleri sonra */}
      {intro.explain ? (
        <GameIntro />
      ) : (
        <>
          <SaveNotice />
          <FlexNotice />
        </>
      )}

      <View style={styles.sceneWrap}>
        {glass ? (
          <GlassScene {...scene} mood={mood} pets={inside} onPet={openPet} onMarket={openMarket} />
        ) : (
          // Piksel görünümü; Cam seçili ama cihaz 3B çizemiyorsa da (onarım, çerçeve, figürler bu sahnede tam)
          <PixelScene {...scene} mood={mood} pets={inside} onPet={openPet} onMarket={openMarket} />
        )}
      </View>

      <View onLayout={(e) => setDock(e.nativeEvent.layout.height)}>
      {urgent ? <PetAlert pet={urgent} onPress={() => setPetId(urgent.interest.id)} /> : null}

      {/* Çekmece şeridi: sıradaki tek görev */}
      <Pressable
        onPress={() => {
          haptic.tap();
          setDrawer(true);
        }}
        accessibilityRole="button"
        accessibilityLabel="Bugünün görevlerini aç"
        style={[styles.peek, face === 'back' && { borderColor: t.primary }]}>
        <View style={styles.grabber} />
        {next && !prefs.showNext ? (
          <Text style={styles.peekEmpty}>Bugünün görevleri · {remaining}</Text>
        ) : next ? (
          <View style={styles.peekRow}>
            {nextIsClass ? <CapIcon size={18} color={t.course} /> : <CategoryIcon category={next.category} size={16} />}
            <View style={{ flex: 1 }}>
              <Text style={styles.peekTitle} numberOfLines={2}>
                {next.title}
              </Text>
              <Text style={[styles.peekMeta, isLate(next, now) && { color: t.accentText }]} numberOfLines={1}>
                {nextIsClass
                  ? `${[nextBlock ? classHours(nextBlock) : next.dueTime, nextBlock?.room, isLate(next, now) && 'katıldın mı?'].filter(Boolean).join(' · ')} · `
                  : next.dueTime
                    ? `${next.dueTime}${isLate(next, now) ? ' · geç kaldın' : ''} · `
                    : ''}
                {remaining > 1 ? `+${remaining - 1} görev daha` : face === 'front' ? (progress.isFull ? 'kalan tek görev' : 'bitince gün tamam') : 'son iş'}
              </Text>
            </View>
            <Pressable
              hitSlop={10}
              accessibilityLabel={nextIsClass ? 'Derse katıldım' : 'Tamamladım'}
              onPress={() => {
                toggleTask(next.id);
              }}
              style={styles.doIt}>
              <CheckIcon size={20} color={t.onAccent} />
            </Pressable>
          </View>
        ) : (
          <Text style={styles.peekEmpty}>
            {faceTasks.length === 0
              ? face === 'front'
                ? 'Bugün için görev ekle'
                : 'Güne özel iş yok'
              : face === 'front'
                ? 'Hepsi bitti'
                : 'Güne özel işler bitti'}
          </Text>
        )}
      </Pressable>
      </View>
      <Fab onPress={() => setAddOpen(true)} bottom={dock + S.sm} />

      <TodaySheet visible={drawer} onClose={() => setDrawer(false)} face={face} onFaceChange={setFace} />
      {petId ? <PetSheet pets={pets} openId={petId} onOpen={setPetId} onClose={() => setPetId(null)} /> : null}
      <BreakFx />
      {market ? <MarketSheet onClose={() => setMarket(false)} /> : null}
      <DayInspectSheet day={inspect} onClose={() => setInspect(null)} />
      <TaskSheet visible={addOpen} onClose={() => setAddOpen(false)} initialFace={face} />
      {intro.welcome ? <Welcome /> : null}
    </View>
  );
}

/** Koçun o pete özel tek satırlık uyarısı; yalnızca gerektiğinde görünür. */
function PetAlert({ pet, onPress }: { pet: Pet; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${pet.interest.name}: ${pet.note}`}
      style={styles.alert}>
      <PetArt pet={pet} px={2.5} />
      <View style={{ flex: 1 }}>
        <Text style={styles.alertName} numberOfLines={1}>
          {pet.interest.name}
        </Text>
        <Text style={styles.alertText} numberOfLines={1}>
          {petFacts(pet.input)}
        </Text>
      </View>
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.screen, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
    hud: { marginHorizontal: S.sm, paddingTop: 6, paddingBottom: S.sm, backgroundColor: t.surface, borderWidth: t.edge(2), borderColor: t.border, borderRadius: t.r.lg, ...t.panel() },
    topRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: S.lg,
      height: 40,
    },
    gearBtn: { width: 38, height: 38, alignItems: 'flex-start', justifyContent: 'center' },
    name: { flex: 1, color: t.text, fontSize: 17, fontWeight: '800', textAlign: 'center', paddingHorizontal: S.sm },
    flameSlot: { width: 38, alignItems: 'flex-end' },
    sceneWrap: { flex: 1 },
    peek: {
      marginHorizontal: S.lg,
      marginBottom: S.md,
      paddingHorizontal: S.lg,
      paddingTop: S.sm,
      paddingBottom: S.md,
      borderRadius: t.r.lg,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      gap: S.sm,
      ...t.panel(),
    },
    alert: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.md,
      marginHorizontal: S.lg,
      marginBottom: S.sm,
      paddingHorizontal: S.md,
      paddingVertical: 6,
      minHeight: 44,
      borderWidth: t.edge(2),
      borderColor: t.accent,
      borderRadius: t.r.md,
      backgroundColor: t.surface,
      ...t.panel(),
    },
    alertName: { color: t.text, fontWeight: '800', fontSize: 14 },
    alertText: { color: t.textDim, fontSize: 13, lineHeight: 18 },
    grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: t.round(2), backgroundColor: t.border },
    peekRow: { flexDirection: 'row', alignItems: 'center', gap: S.md },
    peekTitle: { color: t.text, fontSize: 16, fontWeight: '800' },
    peekMeta: { color: t.textDim, fontSize: 12, fontWeight: '600', marginTop: 2 },
    peekEmpty: { color: t.textDim, fontSize: 14, fontWeight: '700', textAlign: 'center', paddingVertical: 6 },
    doIt: {
      width: 44,
      height: 44,
      borderRadius: t.round(22),
      backgroundColor: t.accent,
      alignItems: 'center',
      justifyContent: 'center',
      ...t.raised(t.accentDeep),
    },
  });
