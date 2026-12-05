// Kayıt penceresi: hesapsız kişi bir işlem yapmak istediğinde ya da hoş geldin ekranından açılır. Giriş yapılınca
// kendiliğinden kapanır. Kapı mantığı: src/lib/account-gate.ts

import { type Href, router } from 'expo-router';
import { useEffect } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { closeAccount, openAccount, useAccountGate } from '@/lib/account-gate';
import { useRecovery } from '@/lib/recovery';
import { confirmLinkOutcome } from '@/shared/auth-rules';
import { useStyles, useTheme } from '@/theme/theme-context';
import { AuthForm } from './account-card';
import { TextLink } from './auth-ui';
import { RecoveryCard } from './recovery-card';
import { SheetHeader, sheetTop } from './sheet-ui';

// Onay bağlantısından açıldıysa adresteki oturum anahtarları silinir (geçmişte ve adres çubuğunda kalmasın).
const LINK = Platform.OS === 'web' && typeof window !== 'undefined' ? confirmLinkOutcome(window.location.hash) : null;
if (LINK) window.history.replaceState(null, '', window.location.pathname + window.location.search);

/** Onay bağlantısından açıldıysa giriş penceresi açılır. */
function useConfirmLink() {
  useEffect(() => {
    const outcome = LINK;
    if (!outcome) return;
    // Yönlendirici açılışta # kısmını kendi içine alıp adrese geri yazar; aynı sayfaya #'siz geçilerek o da silinir.
    router.replace((window.location.pathname || '/') as Href);
    openAccount(
      'signin',
      outcome === 'confirmed'
        ? { info: 'E-postan onaylandı. Şimdi e-posta ve şifrenle giriş yap.' }
        : { reason: 'Onay bağlantısının süresi dolmuş ya da daha önce kullanılmış. Giriş yapmayı dene; olmazsa onay e-postasını yeniden iste.' },
    );
  }, []);
}

export function AccountGate() {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { open, mode, info, reason, session } = useAccountGate();
  const recovering = useRecovery((s) => s.step !== 'off');
  useConfirmLink();

  if (!open || session === 'member') return null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={closeAccount} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={closeAccount} accessibilityLabel="Kapat" />
        <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.lg }]}>
          <SheetHeader title="Hesap" onClose={closeAccount} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            {reason ? <Text style={[styles.reason, { color: t.text }]}>{reason}</Text> : null}
            {recovering ? (
              <RecoveryCard onDone={() => {}} />
            ) : (
              <AuthForm key={`${mode}|${info ?? ''}`} initialMode={mode} initialInfo={info} />
            )}
            <TextLink label="Şimdilik sadece göz at" onPress={closeAccount} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: t.backdrop },
    sheet: {
      backgroundColor: t.sheetBg,
      borderTopLeftRadius: t.r.xl,
      borderTopRightRadius: t.r.xl,
      borderWidth: t.edge(1),
      borderColor: t.border,
      paddingHorizontal: S.lg,
      paddingTop: S.sm,
      gap: S.md,
      maxHeight: '92%',
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
      ...t.sheet(),
    },
    body: { gap: S.md, paddingBottom: S.md },
    reason: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
  });
