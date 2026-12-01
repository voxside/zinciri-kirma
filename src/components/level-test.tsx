// Seviye tespiti: koç 3-5 soru sorar, yanıtlardan haftalık yol haritası ve pratik görevler çıkar.

import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { askCoach, type CoachReport, type PlanPayload, useCoach } from '@/lib/coach';
import { haptic } from '@/lib/haptics';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { Interest } from '@/types/models';
import { Btn } from './interest-parts';

const ANSWER_MAX = 400;

export function LevelTest({ interest, signedIn }: { interest: Interest; signedIn: boolean }) {
  const styles = useStyles(makeStyles);
  const t = useTheme();
  const busy = useCoach((s) => s.busy);
  const reports = useCoach((s) => s.reports);
  const mine = reports.filter((r) => r.interestId === interest.id);
  const plan = mine.find((r) => r.mode === 'plan');
  const test = mine.find((r) => r.mode === 'assess');
  // Son testin sorularını, ondan sonra hazırlanmış bir plan yoksa göster.
  const open = test && (!plan || Date.parse(test.createdAt) > Date.parse(plan.createdAt)) ? test : undefined;

  const start = () => {
    haptic.tap();
    void askCoach('assess', { interestId: interest.id });
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{interest.name}: seviye testi</Text>
      {open ? (
        <Questions key={open.id} test={open} interest={interest} />
      ) : (
        <>
          <Text style={styles.text}>
            {plan?.payload && 'level' in plan.payload
              ? `Son tespit: ${plan.payload.level}. İlerledikçe testi yenileyebilirsin.`
              : 'Mentor önce 3-5 kısa soruyla seviyeni ve çalışma biçimini ölçer, sonra haftalık yol haritanı çıkarır.'}
          </Text>
          <Btn label={plan ? 'Testi yenile' : 'Teste başla'} primary disabled={!!busy || !signedIn} onPress={start} />
        </>
      )}
      {busy === 'assess' ? (
        <View style={styles.row}>
          <ActivityIndicator color={t.primary} />
          <Text style={styles.text}>Sorular hazırlanıyor…</Text>
        </View>
      ) : null}
    </View>
  );
}

function Questions({ test, interest }: { test: CoachReport; interest: Interest }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const busy = useCoach((s) => s.busy);
  const questions = test.payload && 'questions' in test.payload ? test.payload.questions : [];
  const [answers, setAnswers] = useState<string[]>(() => questions.map(() => ''));
  const set = (i: number, v: string) => setAnswers((a) => a.map((x, k) => (k === i ? v : x)));
  const missing = answers.filter((a) => !a.trim()).length;

  return (
    <View style={{ gap: S.lg }}>
      {questions.map((q, i) => (
        <View key={i} style={{ gap: S.sm }}>
          <Text style={styles.question}>
            {i + 1}. {q.text}
          </Text>
          {q.options.map((o) => {
            const on = answers[i] === o;
            return (
              <Pressable
                key={o}
                onPress={() => {
                  haptic.tap();
                  set(i, on ? '' : o);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[styles.option, on && styles.optionOn]}>
                <Text style={[styles.optionText, on && { color: t.text }]}>{o}</Text>
              </Pressable>
            );
          })}
          <TextInput
            value={q.options.includes(answers[i]) ? '' : answers[i]}
            onChangeText={(v) => set(i, v)}
            multiline
            maxLength={ANSWER_MAX}
            placeholder={q.options.length ? 'Ya da kendi cümlenle yaz' : 'Yanıtın'}
            placeholderTextColor={t.textFaint}
            accessibilityLabel={`${i + 1}. soru yanıtı`}
            style={styles.input}
          />
        </View>
      ))}
      <Btn
        label={busy === 'plan' ? 'Yol haritası hazırlanıyor…' : missing ? `${missing} soru kaldı` : 'Yol haritamı çıkar'}
        primary
        disabled={!!busy || missing > 0}
        onPress={() => {
          haptic.complete();
          void askCoach('plan', {
            interestId: interest.id,
            answers: questions.map((q, i) => ({ q: q.text, a: answers[i].trim() })),
          });
        }}
      />
    </View>
  );
}

/** Plandaki pratik görevler: bugüne ya da fikir havuzuna eklenir. */
export function PlanTasks({ payload, interestId }: { payload: PlanPayload; interestId: string | null }) {
  const styles = useStyles(makeStyles);
  const addTask = useAppStore((s) => s.addTask);
  const addItem = useAppStore((s) => s.addInterestItem);
  const [added, setAdded] = useState<Record<string, 'today' | 'pool'>>({});
  if (payload.tasks.length === 0) return null;
  return (
    <View style={{ gap: S.sm }}>
      <Text style={styles.question}>Pratik görevler</Text>
      {payload.tasks.map((x, i) => {
        const key = `${i}:${x.title}`;
        const state = added[key];
        return (
          <View key={key} style={styles.task}>
            <Text style={styles.text}>
              {x.title} · {x.minutes} dk
            </Text>
            {state ? (
              <Text style={styles.done}>{state === 'today' ? 'Bugüne eklendi' : 'Fikir havuzuna eklendi'}</Text>
            ) : (
              <View style={styles.row}>
                <Btn
                  label="Bugüne ekle"
                  onPress={() => {
                    haptic.complete();
                    addTask({ category: 'todo', title: x.title, estMinutes: x.minutes, source: 'ai_chat' });
                    setAdded((a) => ({ ...a, [key]: 'today' }));
                  }}
                />
                {interestId ? (
                  <Btn
                    label="Fikir havuzuna"
                    onPress={() => {
                      haptic.complete();
                      addItem(interestId, 'idea', `${x.title} (${x.minutes} dk)`);
                      setAdded((a) => ({ ...a, [key]: 'pool' }));
                    }}
                  />
                ) : null}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: { padding: S.lg, borderRadius: t.r.lg, backgroundColor: t.surface, borderWidth: t.edge(1.5), borderColor: t.primary, gap: S.md, ...t.panel() },
    title: { color: t.text, fontSize: 16, fontWeight: '800', lineHeight: 22 },
    text: { color: t.textDim, fontSize: 14, lineHeight: 20 },
    question: { color: t.text, fontSize: 15, fontWeight: '700', lineHeight: 21 },
    row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: S.sm },
    option: { minHeight: 44, justifyContent: 'center', paddingHorizontal: S.md, paddingVertical: S.sm, borderRadius: t.r.md, borderWidth: t.edge(1.5), borderColor: t.border, backgroundColor: t.well },
    optionOn: { borderColor: t.primary, backgroundColor: t.primarySoft },
    optionText: { color: t.textDim, fontSize: 14, lineHeight: 20, fontWeight: '600' },
    input: {
      minHeight: 48,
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
    task: { gap: S.sm, padding: S.md, borderRadius: t.r.md, borderWidth: t.edge(1), borderColor: t.border },
    done: { color: t.cat.todo, fontSize: 13, fontWeight: '700' },
  });
