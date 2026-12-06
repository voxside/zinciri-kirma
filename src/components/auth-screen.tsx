// Zorunlu hesap: oturumu olmayan kişi uygulamaya giremez, önce bu karşılama ekranını görür. "Hesap Oluştur" ya da
// "Hesabım var · Giriş yap" ile form aynı ekranda açılır. Bu cihazda ilk açılışta önce 4 tanıtım ekranı gelir
// (src/components/intro-slides.tsx); "Atla" bu karşılamaya, son ekran doğrudan forma geçer. Giriş yapılınca kök düzen (src/app/_layout.tsx) uygulamaya geçer.

import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { type AccountMode, useAccountGate } from '@/lib/account-gate';
import { useRecovery } from '@/lib/recovery';
import { useWelcome, useWelcomeReady } from '@/store/welcome-store';
import { useStyles } from '@/theme/theme-context';
import { BaseKor } from '@/glass/wardrobe';
import { AuthForm } from './account-card';
import { IntroSlides } from './intro-slides';
import { LinkButton, NightScene, PillButton, ProgressTop, Subtitle, TwoTone } from './onboard-ui';
import { RecoveryCard } from './recovery-card';

export function AuthScreen() {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  // Onay bağlantısından gelindiyse (account-gate) form doğrudan girişte açılır.
  const gate = useAccountGate();
  const recovering = useRecovery((s) => s.step !== 'off');
  const [mode, setMode] = useState<AccountMode | null>(gate.open ? gate.mode : null);
  const form = mode !== null || recovering;
  // Bağlantıyı bu cihazda ilk kez açan kişi önce tanıtımı görür (onay bağlantısından ya da şifre kurtarmadan gelen görmez).
  const welcomeReady = useWelcomeReady();
  const seen = useWelcome((s) => s.seen);
  if (!form && !gate.open && !welcomeReady) return <View style={styles.screen} />;
  if (!form && !gate.open && !seen) return <IntroSlides mode="auth" onDone={() => {}} onSignup={() => setMode('signup')} onSignin={() => setMode('signin')} />;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + S.md, paddingBottom: insets.bottom + S.lg }]}>
      {form ? (
        <Animated.View key="form" entering={FadeIn.duration(220)} exiting={FadeOut.duration(150)} style={styles.flex}>
          <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.inner}>
              <ProgressTop value={0} onBack={recovering ? undefined : () => setMode(null)} />
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.inner, styles.formBody]}>
              <TwoTone lead={mode === 'signin' ? 'Tekrar' : 'Hesabını'} rest={mode === 'signin' ? ' hoş geldin' : ' oluştur'} />
              <Subtitle>
                {mode === 'signin'
                  ? 'E-posta ve şifrenle giriş yap; zincirin ve canlıların seni bekliyor.'
                  : 'Verilerin buluta yedeklenir; telefonun değişse de zincirin kaybolmaz.'}
              </Subtitle>
              <View style={styles.formCard}>
                {recovering ? (
                  <RecoveryCard onDone={() => {}} />
                ) : (
                  <AuthForm key={`${mode}|${gate.info ?? ''}`} initialMode={mode ?? 'signup'} initialInfo={gate.info} />
                )}
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </Animated.View>
      ) : (
        <Animated.View key="hello" entering={FadeIn.duration(260)} exiting={FadeOut.duration(150)} style={styles.flex}>
          <View style={[styles.inner, styles.hello]}>
            <TwoTone center lead="Her gün" rest={' bir halka.\nZincirini kırma!'} />
            <Subtitle center>Görevlerini bitir, halkanı doldur, su dünyandaki canlıları mutlu et. Başlamak için en iyi zaman şimdi.</Subtitle>
          </View>
          <View style={styles.scene}>
            <NightScene height={340}>
              <View style={styles.hero}>
                <BaseKor mood="happy" size={150} />
              </View>
            </NightScene>
          </View>
          <View style={[styles.inner, styles.actions]}>
            <PillButton label="Hesap Oluştur" onPress={() => setMode('signup')} />
            <LinkButton label="Hesabım var · Giriş yap" onPress={() => setMode('signin')} />
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.bg },
    flex: { flex: 1 },
    inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: S.xl },
    hello: { paddingTop: S.xxl },
    scene: { flex: 1, justifyContent: 'center' },
    hero: { marginBottom: 48 },
    actions: { gap: S.sm, paddingTop: S.lg },
    formBody: { paddingTop: S.xl, paddingBottom: S.xxl },
    formCard: { marginTop: S.xl },
  });
