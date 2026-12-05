// İlk açılış rehberi. Hesapsız kişi: kısa tanıtım + hesap aç / giriş yap / önce göz at. Hesaplı kişi: tanıtım, ad
// (kayıtta yazılmadıysa) ve ilk görev; her adım atlanabilir. Bitince ya da atlanınca bir daha çıkmaz (ayar hesapla eşitlenir).

import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { isGuest, openAccount, useAccountGate } from '@/lib/account-gate';
import { haptic } from '@/lib/haptics';
import { NAME_MAX } from '@/shared/settings';
import { useAppStore } from '@/store/app-store';
import { setPrefs, usePrefs } from '@/store/settings-store';
import { useStyles, useTheme } from '@/theme/theme-context';

type Step = 'intro' | 'name' | 'task';
const ORDER: Step[] = ['intro', 'name', 'task'];

export function Welcome() {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const addTask = useAppStore((s) => s.addTask);
  const guest = useAccountGate(() => isGuest());
  const savedName = usePrefs().name;
  const [step, setStep] = useState<Step>('intro');
  const [name, setName] = useState('');
  const [task, setTask] = useState('');
  // Kayıt penceresinde ad yazıldıysa ad adımı atlanır.
  const view: Step | 'guest' = guest ? 'guest' : step === 'name' && savedName ? 'task' : step;

  const finish = (title?: string) => {
    haptic.tap();
    if (title) addTask({ category: 'todo', title });
    setPrefs({ introDone: true, ...(name.trim() ? { name: name.trim() } : {}) });
  };
  const next = () => {
    haptic.tap();
    setStep(view === 'intro' ? 'name' : 'task');
  };
  /** Hesap penceresi açılır; giriş yapılınca rehber ad / ilk görev adımıyla sürer. */
  const account = (mode: 'signup' | 'signin') => {
    haptic.tap();
    setStep('name');
    openAccount(mode);
  };

  return (
    <Modal visible animationType="fade" onRequestClose={() => finish()}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
        <View style={[styles.body, { paddingTop: insets.top + S.xl, paddingBottom: insets.bottom + S.lg }]}>
          {view === 'guest' ? null : (
            <View style={styles.dots} accessibilityLabel={`Adım ${ORDER.indexOf(view) + 1} / 3`}>
              {ORDER.map((s) => (
                <View key={s} style={[styles.dot, s === view && { backgroundColor: t.primary, width: 22 }]} />
              ))}
            </View>
          )}

          {view === 'guest' || view === 'intro' ? (
            <View style={styles.main}>
              <Text style={styles.title}>Zinciri Kırma</Text>
              <Text style={styles.text}>Her gün yapacaklarını yaz. Bitirdikçe halka dolar, dolu günler zinciri uzatır.</Text>
              <Text style={styles.text}>Bir gün kaçırırsan dert etme: haftada bir gün esneme hakkın var, zincir kopmaz.</Text>
              {view === 'guest' ? <Text style={styles.text}>Başlamak için ücretsiz bir hesap aç. İstersen önce göz at.</Text> : null}
            </View>
          ) : view === 'name' ? (
            <View style={styles.main}>
              <Text style={styles.title}>Sana nasıl seslenelim?</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                maxLength={NAME_MAX}
                autoFocus
                placeholder="Adın (isteğe bağlı)"
                placeholderTextColor={t.textFaint}
                accessibilityLabel="Adın"
                returnKeyType="next"
                onSubmitEditing={next}
                style={styles.input}
              />
            </View>
          ) : (
            <View style={styles.main}>
              <Text style={styles.title}>Bugün yapacağın tek bir şey</Text>
              <Text style={styles.text}>Küçük olsun. “Bulaşıkları yerleştir” gibi 10 dakikalık bir iş yeter.</Text>
              <TextInput
                value={task}
                onChangeText={setTask}
                maxLength={120}
                autoFocus
                placeholder="Görev"
                placeholderTextColor={t.textFaint}
                accessibilityLabel="İlk görevin"
                returnKeyType="done"
                onSubmitEditing={() => task.trim() && finish(task.trim())}
                style={styles.input}
              />
            </View>
          )}

          <View style={styles.actions}>
            {view === 'guest' ? (
              <>
                <Pressable onPress={() => account('signup')} accessibilityRole="button" style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
                  <Text style={styles.primaryText}>Hesap oluştur</Text>
                </Pressable>
                <Pressable onPress={() => account('signin')} accessibilityRole="button" style={styles.secondary}>
                  <Text style={styles.secondaryText}>Zaten hesabım var, giriş yap</Text>
                </Pressable>
                <Pressable onPress={() => finish()} accessibilityRole="button" style={styles.secondary}>
                  <Text style={styles.secondaryText}>Önce göz at</Text>
                </Pressable>
              </>
            ) : view !== 'task' ? (
              <>
                <Pressable onPress={next} accessibilityRole="button" style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
                  <Text style={styles.primaryText}>{view === 'intro' ? 'Başlayalım' : name.trim() ? 'Devam' : 'Atla'}</Text>
                </Pressable>
                <Pressable onPress={() => finish()} accessibilityRole="button" style={styles.secondary}>
                  <Text style={styles.secondaryText}>Rehberi kapat</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Pressable
                  onPress={() => finish(task.trim() || undefined)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
                  <Text style={styles.primaryText}>{task.trim() ? 'Ekle ve başla' : 'Şimdilik geç'}</Text>
                </Pressable>
                <Pressable onPress={() => finish()} accessibilityRole="button" style={styles.secondary}>
                  <Text style={styles.secondaryText}>Rehberi kapat</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    // Opak zemin: cam görünümde t.screen saydam; tam ekran pencere sayfanın beyaz zeminine düşüp gece yazıyı okunmaz yapıyordu.
    screen: { flex: 1, backgroundColor: t.bg },
    body: { flex: 1, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: S.xl, gap: S.xl },
    dots: { flexDirection: 'row', gap: 6, alignSelf: 'center' },
    dot: { width: 8, height: 8, borderRadius: t.r.pill, backgroundColor: t.textFaint },
    main: { flex: 1, justifyContent: 'center', gap: S.lg },
    title: { color: t.text, ...t.type.display },
    text: { color: t.textDim, fontSize: 17, lineHeight: 25 },
    input: {
      minHeight: 54,
      backgroundColor: t.well,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      color: t.text,
      fontSize: 18,
      paddingHorizontal: S.md,
    },
    actions: { gap: S.sm },
    primary: { minHeight: 54, borderRadius: t.r.md, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', ...t.raised(t.accentDeep) },
    pressed: { transform: [{ scale: 0.98 }] },
    primaryText: { color: t.onAccent, fontSize: 17, fontWeight: '800' },
    secondary: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    secondaryText: { color: t.textDim, fontSize: 15, fontWeight: '700' },
  });
