import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { AccountMode } from '@/lib/account-gate';
import { startRecovery, useRecovery } from '@/lib/recovery';
import { signOutAndWipe } from '@/lib/sign-out';
import { resendConfirmation, signInWithPassword, signUpWithPassword } from '@/lib/supabase';
import { syncNow, useSyncStatus } from '@/lib/sync';
import { isEmail, MIN_PASSWORD, normalizeEmail, NOT_CONFIRMED, passwordProblem, RESEND_WAIT_S, secondsLeft } from '@/shared/auth-rules';
import { NAME_MAX } from '@/shared/settings';
import { setPrefs } from '@/store/settings-store';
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
        <AuthButton label="Çıkış yap" ghost onPress={() => void signOutAndWipe()} />
      </View>
    </View>
  );
}

function SignedOut() {
  const recovering = useRecovery((s) => s.step !== 'off');
  const [info, setInfo] = useState<string | null>(null);
  return recovering ? (
    <RecoveryCard onDone={setInfo} />
  ) : (
    <AuthForm
      initialInfo={info}
      intro="Görev eklemek ve zincirini büyütmek için hesap gerekli. Verilerin buluta yedeklenir, telefonun değişse de kaybolmaz."
    />
  );
}

/**
 * Giriş / hesap oluşturma formu (karşılama ekranı ve Ayarlar). Yeni hesapta e-posta, şifre ve ad zorunlu.
 * E-posta onayı zorunlu: onaylanmamış hesapta onay e-postası yeniden istenebilir.
 */
export function AuthForm({
  initialMode = 'signin',
  initialInfo = null,
  intro,
}: {
  initialMode?: AccountMode;
  initialInfo?: string | null;
  intro?: string;
}) {
  const t = useTheme();
  const styles = useStyles(makeAuthStyles);
  const [mode, setMode] = useState<AccountMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(initialInfo);
  /** Onay bekleyen adres ve son gönderim zamanı */
  const [unconfirmed, setUnconfirmed] = useState<{ email: string; sentAt: number } | null>(null);

  const weak = mode === 'signup' && password ? passwordProblem(password, email) : null;
  // Yeni hesapta ad zorunlu (ana ekranda ve koçta kişiye adıyla seslenilir).
  const canSubmit = isEmail(email) && password.length > 0 && !weak && (mode === 'signin' || name.trim().length > 0);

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
        setPrefs({ name: name.trim().slice(0, NAME_MAX) });
        if (needsConfirmation) {
          setInfo(`Hesabın açıldı. ${normalizeEmail(email)} adresine bir onay bağlantısı gönderdik. Bağlantıya tıkla, sonra buraya dönüp aynı e-posta ve şifreyle giriş yap.`);
          setUnconfirmed({ email: normalizeEmail(email), sentAt: Date.now() });
          setMode('signin');
        }
      }
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      setMsg(text);
      if (text === NOT_CONFIRMED) setUnconfirmed((u) => (u?.email === normalizeEmail(email) ? u : { email: normalizeEmail(email), sentAt: 0 }));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!unconfirmed || busy) return;
    const wait = secondsLeft(unconfirmed.sentAt, RESEND_WAIT_S, Date.now());
    if (wait > 0) {
      setMsg(`Yeni onay e-postası için ${wait} sn bekle.`);
      return;
    }
    setBusy(true);
    setMsg(null);
    setInfo(null);
    try {
      const r = await resendConfirmation(unconfirmed.email);
      if (r.ok) {
        setUnconfirmed({ ...unconfirmed, sentAt: Date.now() });
        setInfo('Onay e-postasını yeniden gönderdik. Gelen kutuna, gerekirse gereksiz (spam) klasörüne bak.');
      } else setMsg(r.message);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{mode === 'signin' ? 'Hesabına giriş yap' : 'Hesap oluştur'}</Text>
      {intro ? <Text style={styles.text}>{intro}</Text> : null}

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
      {mode === 'signup' ? (
        <AuthInput
          value={name}
          onChangeText={setName}
          placeholder="Adın"
          autoCapitalize="words"
          autoComplete="name"
          maxLength={NAME_MAX}
          onSubmitEditing={() => void submit()}
        />
      ) : null}
      <AuthButton
        label={mode === 'signin' ? 'Giriş yap' : 'Hesap oluştur'}
        busy={busy}
        disabled={!canSubmit}
        onPress={() => void submit()}
      />
      <AuthMessage error={weak ?? msg} info={info} />
      {unconfirmed && mode === 'signin' ? (
        <TextLink label="Onay e-postasını tekrar gönder" onPress={() => void resend()} disabled={busy} />
      ) : null}
      {mode === 'signin' ? (
        <TextLink label="Şifremi unuttum" onPress={() => startRecovery(email)} disabled={busy} />
      ) : null}
    </View>
  );
}
