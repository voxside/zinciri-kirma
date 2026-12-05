import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { Btn } from '@/components/interest-parts';
import { LevelTest, PlanTasks } from '@/components/level-test';
import { Chip } from '@/components/pickers';
import { BackLink } from '@/components/ui';
import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { useInterestWeeks, useMentorSignals } from '@/hooks/use-interests';
import { openAccount } from '@/lib/account-gate';
import { askCoach, type CoachMode, type CoachReport, loadReports, useCoach } from '@/lib/coach';
import { dayKey, formatLongDate, formatTime } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { useSyncStatus } from '@/lib/sync';
import { PROFILE_MAX } from '@/shared/settings';
import { setPrefs, usePrefs } from '@/store/settings-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import { ChevronIcon } from '@/components/icons';

const MODES: { mode: Exclude<CoachMode, 'ask' | 'assess' | 'plan'>; label: string; hint: string }[] = [
  { mode: 'mentor', label: 'Mentor takibi', hint: 'Haftan nasıl gidiyor, nerede sapıyorsun, Pazar’a kadar ne yapmalı' },
  { mode: 'roadmap', label: 'Yol haritası', hint: 'Yaptıklarından sıradaki mikro-projelere ve tekniklere' },
  { mode: 'trends', label: 'Gündem ve içerik', hint: 'Güncel eğilimler, örnek vaka, video ve arama önerileri' },
];
const MODE_LABEL: Record<CoachMode, string> = { mentor: 'Mentor takibi', roadmap: 'Yol haritası', trends: 'Gündem ve içerik', ask: 'Soru', assess: 'Seviye testi', plan: 'Kişisel yol haritası' };

export default function CoachScreen() {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const interests = useInterestWeeks();
  const signals = useMentorSignals();
  const { reports, busy, error, remaining } = useCoach();
  const status = useSyncStatus((s) => s.status);
  const signedIn = status !== 'off' && status !== 'signed_out';
  const [picked, setPicked] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const focus = interests.find((x) => x.interest.id === picked)?.interest;
  // Bir alan seçilince önce seviye ölçülür; yol haritası ondan sonra açılır.
  const needsTest = !!focus && !reports.some((r) => r.mode === 'plan' && r.interestId === focus.id);
  const shown = reports.filter((r) => r.mode !== 'assess' && (!focus || r.interestId === focus.id));

  useEffect(() => {
    void loadReports();
  }, [signedIn]);

  const run = (mode: CoachMode) => {
    haptic.tap();
    const q = question.trim();
    void askCoach(mode, { interestId: focus?.id, question: mode === 'ask' ? q : undefined }).then((ok) => {
      if (ok && mode === 'ask') setQuestion('');
    });
  };

  return (
    <ScrollView
      style={styles.screen}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + S.md }]}>
      <BackLink label="Gelişim" onPress={() => router.navigate('/interests')} />
      <Text style={styles.title}>Koç</Text>

      {signals.length > 0 ? (
        <View style={styles.signals}>
          <Text style={styles.cardTitle}>Dikkat etmen gerekenler</Text>
          {signals.slice(0, 5).map((s) => (
            <Text key={s.kind + s.interestId} style={styles.signal}>
              {s.text}
            </Text>
          ))}
        </View>
      ) : null}

      {focus ? <LevelTest key={focus.id} interest={focus} signedIn={signedIn} /> : null}

      <View style={styles.card}>
        {interests.length > 0 ? (
          <View style={{ gap: S.sm }}>
            <Text style={styles.label}>Odak</Text>
            <View style={styles.chips}>
              <Chip label="Tüm alanlar" active={!focus} onPress={() => setPicked(null)} />
              {interests.map(({ interest }) => (
                <Chip key={interest.id} label={interest.name} active={focus?.id === interest.id} onPress={() => setPicked(interest.id)} />
              ))}
            </View>
          </View>
        ) : (
          <Text style={styles.hint}>Önce Gelişim’e bir ilgi alanı ekle.</Text>
        )}
        {MODES.filter((m) => !(needsTest && m.mode === 'roadmap')).map((m) => (
          <Pressable
            key={m.mode}
            onPress={() => run(m.mode)}
            disabled={!!busy || !signedIn}
            accessibilityRole="button"
            accessibilityState={{ busy: busy === m.mode, disabled: !!busy || !signedIn }}
            style={({ pressed }) => [styles.mode, pressed && { backgroundColor: t.surface2 }, (!!busy || !signedIn) && busy !== m.mode && { opacity: 0.5 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modeTitle}>{m.label}</Text>
              <Text style={styles.hint}>{m.hint}</Text>
            </View>
            {busy === m.mode ? <ActivityIndicator color={t.primary} /> : <ChevronIcon />}
          </Pressable>
        ))}
        <View style={styles.ask}>
          <TextInput
            value={question}
            onChangeText={setQuestion}
            multiline
            maxLength={600}
            placeholder="Koça bir şey sor"
            placeholderTextColor={t.textFaint}
            accessibilityLabel="Koça soru"
            style={styles.input}
          />
          <Btn label={busy === 'ask' ? 'Yazıyor…' : 'Sor'} primary disabled={!question.trim() || !!busy || !signedIn} onPress={() => run('ask')} />
        </View>
        {!signedIn ? (
          <Pressable onPress={() => openAccount('signin')} accessibilityRole="button">
            <Text style={[styles.hint, { color: t.primary, fontWeight: '700' }]}>Koçu kullanmak için hesabına giriş yap</Text>
          </Pressable>
        ) : null}
        {busy ? <Text accessibilityLiveRegion="polite" style={styles.hint}>Yanıt hazırlanıyor (en çok 1 dk)</Text> : null}
        {error ? (
          <Text role="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {remaining !== null ? <Text style={styles.hint}>Bugün kalan istek: {remaining}</Text> : null}
      </View>

      {shown.slice(0, 20).map((r, i) => (
        <Report key={r.id} report={r} open={i === 0} name={interests.find((x) => x.interest.id === r.interestId)?.interest.name} />
      ))}

      <ProfileCard />
      <Text style={styles.foot}>
        Koç yapay zekâdır ve yanılabilir. Yanıt hazırlanırken ilgi alanların, görev ve ders özetlerin ile profilin Claude’a gönderilir.
      </Text>
    </ScrollView>
  );
}

function Report({ report, open, name }: { report: CoachReport; open: boolean; name?: string }) {
  const styles = useStyles(makeStyles);
  const [toggled, setToggled] = useState(false);
  const shown = open !== toggled;
  const at = new Date(report.createdAt);
  return (
    <View style={styles.card}>
      <Pressable onPress={() => setToggled((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: shown }}>
        <Text style={styles.cardTitle}>{report.question ?? `${MODE_LABEL[report.mode]}${name ? ` · ${name}` : ''}`}</Text>
        <Text style={styles.hint}>
          {formatLongDate(dayKey(at))} {formatTime(at)}
        </Text>
      </Pressable>
      {shown ? (
        <>
          {report.payload && 'level' in report.payload ? (
            <View style={styles.level}>
              <Text style={styles.p}>{report.payload.level}</Text>
              {report.payload.style ? <Text style={styles.hint}>{report.payload.style}</Text> : null}
            </View>
          ) : null}
          <RichText text={report.text} />
          {report.payload && 'tasks' in report.payload ? <PlanTasks payload={report.payload} interestId={report.interestId} /> : null}
          {report.sources.length > 0 ? (
            <View style={{ gap: 2 }}>
              <Text style={styles.label}>Kaynaklar</Text>
              {report.sources.map((s) => (
                <Pressable
                  key={s.url}
                  onPress={() => {
                    if (s.url.startsWith('https://')) void Linking.openURL(s.url);
                  }}
                  accessibilityRole="link"
                  style={styles.source}>
                  <Text style={styles.link} numberOfLines={2}>
                    {s.title}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** Başlık, madde ve kalın yazıdan ibaret sade gösterim. */
function RichText({ text }: { text: string }) {
  const styles = useStyles(makeStyles);
  const bold = (line: string) =>
    line.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <Text key={i} style={styles.bold}>{part}</Text> : part));
  return (
    <View style={{ gap: 6 }}>
      {text.split('\n').map((raw, i) => {
        const line = raw.trim();
        if (!line) return null;
        const heading = /^#{1,4}\s+(.*)$/.exec(line);
        if (heading) return <Text key={i} style={styles.h}>{heading[1]}</Text>;
        const item = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
        if (item)
          return (
            <View key={i} style={styles.li}>
              <Text style={styles.p}>•</Text>
              <Text style={[styles.p, { flex: 1 }]}>{bold(item[1])}</Text>
            </View>
          );
        return <Text key={i} style={styles.p}>{bold(line)}</Text>;
      })}
    </View>
  );
}

/** Koçun bildiği profil: hesapla eşitlenir; yazma bitince kaydedilir. */
function ProfileCard() {
  const profile = usePrefs().coachProfile;
  return <ProfileInput key={profile} value={profile} />;
}

function ProfileInput({ value }: { value: string }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const [text, setText] = useState(value);
  const latest = useRef(value);
  const commit = () => {
    const v = latest.current.trim();
    if (v !== value) setPrefs({ coachProfile: v });
  };
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });
  useEffect(() => () => commitRef.current(), []);
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Koç seni nasıl tanısın?</Text>
      <TextInput
        value={text}
        onChangeText={(v) => {
          latest.current = v;
          setText(v);
        }}
        onBlur={commit}
        multiline
        maxLength={PROFILE_MAX}
        placeholder="Örn. Okuduğum bölüm, üzerinde çalıştığım marka, bir yıl sonra olmak istediğim yer…"
        placeholderTextColor={t.textFaint}
        accessibilityLabel="Koç profili"
        style={[styles.input, { minHeight: 110 }]}
      />
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.screen },
    content: { paddingHorizontal: S.lg, paddingBottom: S.xxl, gap: S.lg, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
    title: { color: t.text, ...t.type.display },
    card: { padding: S.lg, borderRadius: t.r.lg, backgroundColor: t.surface, borderWidth: t.edge(1), borderColor: t.border, gap: S.md, ...t.panel() },
    cardTitle: { color: t.text, fontSize: 16, fontWeight: '800', lineHeight: 22 },
    level: { gap: 4, padding: S.md, borderRadius: t.r.md, backgroundColor: t.primarySoft },
    signals: { padding: S.lg, borderRadius: t.r.lg, backgroundColor: t.accent + '1F', borderWidth: t.edge(1), borderColor: t.accent, gap: S.sm },
    signal: { color: t.text, fontSize: 14, lineHeight: 20 },
    label: { color: t.textDim, fontSize: 13, fontWeight: '700' },
    hint: { color: t.textDim, fontSize: 13, lineHeight: 18 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    mode: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.md,
      minHeight: 60,
      paddingHorizontal: S.md,
      paddingVertical: S.sm,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
    },
    modeTitle: { color: t.text, fontSize: 15, fontWeight: '800' },
    chevron: { color: t.textDim, fontSize: 22, fontWeight: '700' },
    ask: { gap: S.sm },
    input: {
      minHeight: 64,
      textAlignVertical: 'top',
      backgroundColor: t.well,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      color: t.text,
      fontSize: 16,
      lineHeight: 22,
      padding: S.md,
    },
    error: { color: t.danger, fontSize: 14, lineHeight: 20, fontWeight: '600' },
    h: { color: t.text, fontSize: 16, fontWeight: '800', marginTop: S.sm },
    p: { color: t.text, fontSize: 15, lineHeight: 22 },
    li: { flexDirection: 'row', gap: S.sm },
    bold: { fontWeight: '800' },
    source: { minHeight: 40, justifyContent: 'center' },
    link: { color: t.primary, fontSize: 14, fontWeight: '700' },
    foot: { color: t.textDim, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  });
