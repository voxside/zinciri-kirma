import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { startRecovery, useRecovery } from '@/lib/recovery';
import { signInWithPassword, signOut, signUpWithPassword } from '@/lib/supabase';
import { syncNow, useSyncStatus } from '@/lib/sync';
import { isEmail, MIN_PASSWORD, passwordProblem } from '@/shared/auth-rules';
import { useStyles, useTheme } from '@/theme/theme-context';
import { AuthButton, AuthInput, AuthMessage, makeAuthStyles, PasswordInput, TextLink } from './auth-ui';
import { RecoveryCard } from './recovery-card';

/** Bulut hesabı ve senkronizasyon durumu. */
export function AccountCard() {
  const t = useTheme();
  const styles = useStyles(makeAuthStyles);
  const { status, email, lastSyncedAt, error, note } = useSyncStatus();

  if (status === 'off') {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Bulut senkronu kapalı</Text>
        <Text style={styles.text}>
          Veriler şu an sadece bu cihazda. Bulut bağlantı bilgileri bu sürüme eklenmemiş (Vercel ortam değişkenleri
          veya .env).
        </Text>
      </View>
    );
  }

  if (status === 'signed_out') return <SignedOut />;

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.dot, { backgroundColor: status === 'error' ? t.danger : t.cat.shopping }]} />
        <Text style={styles.title}>{email}</Text>
      </View>
      <Text style={styles.text}>
        {status === 'syncing'
          ? 'Senkronize ediliyor…'
          : status === 'paused'
            ? 'Zaman simülasyonu açık — senkron duraklatıldı.'
            : status === 'error'
              ? `Senkron hatası: ${error}`
              : lastSyncedAt
                ? `Son senkron: ${new Date(lastSyncedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`
                : 'Bağlı'}
      </Text>
      {note ? <Text style={styles.text}>{note}</Text> : null}
      <View style={styles.row}>
        <AuthButton label="Şimdi senkronla" onPress={() => void syncNow()} busy={status === 'syncing'} />
        <AuthButton label="Çıkış yap" ghost onPress={() => void syncNow().then(signOut)} />
      </View>
    </View>
  );
}

function SignedOut() {
  const recovering = useRecovery((s) => s.step !== 'off');
  const [info, setInfo] = useState<string | null>(null);
  return recovering ? <RecoveryCard onDone={setInfo} /> : <SignIn initialInfo={info} />;
}

function SignIn({ initialInfo }: { initialInfo: string | null }) {
  const t = useTheme();
  const styles = useStyles(makeAuthStyles);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(initialInfo);

  const weak = mode === 'signup' && password ? passwordProblem(password, email) : null;
  const canSubmit = isEmail(email) && password.length > 0 && !weak;

  const submit = async () => {
    if (!canSubmit || busy) return;
    setBusy(true);
    setMsg(null);
    setInfo(null);
    try {
      if (mode === 'signin') {
        await signInWithPassword(email, password);
      } else {
        const { needsConfirmation } = await signUpWithPassword(email, password);
        if (needsConfirmation) {
          setInfo(
            'Hesabın açıldı. E-postana gelen onay bağlantısına tıkla, sonra buraya dönüp aynı e-posta ve şifreyle giriş yap.',
          );
          setMode('signin');
        }
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Buluta bağlan</Text>
      <Text style={styles.text}>
        Verilerin buluta yedeklenir ve aynı hesapla girdiğin her cihazda görünür. Telefondaki mevcut görevlerin ilk
        girişte yüklenir.
      </Text>

      <View style={styles.tabs}>
        {(['signin', 'signup'] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => {
              setMode(m);
              setMsg(null);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: mode === m }}
            style={[styles.tab, mode === m && { backgroundColor: t.primarySoft, borderColor: t.primary }]}>
            <Text style={[styles.tabText, mode === m && { color: t.text }]}>
              {m === 'signin' ? 'Giriş yap' : 'Hesap oluştur'}
            </Text>
          </Pressable>
        ))}
      </View>

      <AuthInput
        value={email}
        onChangeText={setEmail}
        placeholder="E-posta"
        keyboardType="email-address"
        autoComplete="email"
      />
      <PasswordInput
        value={password}
        onChangeText={setPassword}
        placeholder={mode === 'signup' ? `Şifre belirle (en az ${MIN_PASSWORD} karakter)` : 'Şifre'}
        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
        onSubmitEditing={() => void submit()}
      />
      <AuthButton
        label={mode === 'signin' ? 'Giriş yap' : 'Hesap oluştur'}
        busy={busy}
        disabled={!canSubmit}
        onPress={() => void submit()}
      />
      <AuthMessage error={weak ?? msg} info={info} />
      {mode === 'signin' ? (
        <TextLink label="Şifremi unuttum" onPress={() => startRecovery(email)} disabled={busy} />
      ) : null}
    </View>
  );
}
