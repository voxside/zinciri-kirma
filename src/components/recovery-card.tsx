// "Şifremi unuttum" ekranları. Akışın kendisi: src/lib/recovery.ts

import { useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';

import { cancelRecovery, finishRecovery, requestCode, setNewPassword, useRecovery, verifyCode } from '@/lib/recovery';
import {
  CODE_TTL_S,
  formatClock,
  isCode,
  isEmail,
  MAX_ATTEMPTS,
  MIN_PASSWORD,
  normalizeCode,
  passwordProblem,
  RESEND_WAIT_S,
  secondsLeft,
} from '@/shared/auth-rules';
import { useStyles } from '@/theme/theme-context';
import { AuthButton, AuthInput, AuthMessage, makeAuthStyles, PasswordInput, TextLink } from './auth-ui';

/** Gerçek saat (zaman simülasyonundan bağımsız), saniyede bir. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 1000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && tick());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, []);
  return now;
}

function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, clearError: () => setError(null) };
}

export function RecoveryCard({ onDone }: { onDone: (info: string) => void }) {
  const step = useRecovery((s) => s.step);
  if (step === 'code') return <CodeStep />;
  if (step === 'password') return <PasswordStep onDone={onDone} />;
  return <EmailStep />;
}

function EmailStep() {
  const styles = useStyles(makeAuthStyles);
  const initial = useRecovery((s) => s.email);
  const [email, setEmail] = useState(initial);
  const { busy, error, run } = useTask();
  const ok = isEmail(email);
  const submit = () => ok && void run(() => requestCode(email));

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Şifreni sıfırla</Text>
      <Text style={styles.text}>Hesabının e-postasını yaz; sana tek kullanımlık bir kod gönderelim.</Text>
      <AuthInput
        value={email}
        onChangeText={setEmail}
        placeholder="E-posta"
        keyboardType="email-address"
        autoComplete="email"
        autoFocus={!initial}
        returnKeyType="send"
        onSubmitEditing={submit}
      />
      <AuthButton label="Kod gönder" busy={busy} disabled={!ok} onPress={submit} />
      <AuthMessage error={error} />
      <TextLink label="Girişe dön" onPress={cancelRecovery} disabled={busy} />
    </View>
  );
}

function CodeStep() {
  const styles = useStyles(makeAuthStyles);
  const { email, sentAt, attempts } = useRecovery();
  const now = useNow();
  const [code, setCode] = useState('');
  const [info, setInfo] = useState<string | null>(null);
  const verify = useTask();
  const resend = useTask();

  const left = secondsLeft(sentAt, CODE_TTL_S, now);
  const wait = secondsLeft(sentAt, RESEND_WAIT_S, now);
  const dead = left === 0 || attempts >= MAX_ATTEMPTS;
  const ok = isCode(code) && !dead;
  const submit = () => {
    setInfo(null);
    resend.clearError();
    if (ok) void verify.run(() => verifyCode(code));
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Kodu gir</Text>
      {/* Adresin kayıtlı olup olmadığını söylemeyiz. */}
      <Text style={styles.text}>
        <Text style={styles.strong}>{email}</Text> kayıtlıysa bir kod gönderdik. Birkaç dakika içinde gelmezse spam klasörüne bak.
      </Text>
      <AuthInput
        value={code}
        onChangeText={(v) => setCode(normalizeCode(v))}
        placeholder="Doğrulama kodu"
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        autoFocus
        editable={!dead}
        returnKeyType="done"
        onSubmitEditing={submit}
        style={code ? styles.code : undefined}
      />
      <Text style={styles.text} accessibilityLabel={dead ? 'Kod artık geçerli değil' : `Kodun süresi ${formatClock(left)}`}>
        {attempts >= MAX_ATTEMPTS
          ? 'Çok fazla yanlış deneme. Yeni bir kod iste.'
          : left === 0
            ? 'Kodun süresi doldu. Yeni bir kod iste.'
            : `Kodun süresi: ${formatClock(left)}`}
      </Text>
      <AuthButton label="Doğrula" busy={verify.busy} disabled={!ok} onPress={submit} />
      <AuthMessage error={resend.error ?? (dead ? null : verify.error)} info={info} />
      <TextLink
        label={resend.busy ? 'Gönderiliyor…' : wait > 0 ? `Tekrar gönder (${wait} sn)` : 'Kodu tekrar gönder'}
        disabled={wait > 0 || resend.busy || verify.busy}
        onPress={() =>
          void resend.run(async () => {
            setInfo(null);
            await requestCode(email);
            verify.clearError();
            setCode('');
            setInfo('Adres kayıtlıysa yeni kod yolda. Her zaman en son gelen kodu kullan.');
          })
        }
      />
      <View style={styles.row}>
        <AuthButton
          label="E-postayı değiştir"
          ghost
          disabled={verify.busy || resend.busy}
          onPress={() => useRecovery.setState({ step: 'email' })}
        />
        <AuthButton label="Vazgeç" ghost disabled={verify.busy || resend.busy} onPress={cancelRecovery} />
      </View>
    </View>
  );
}

function PasswordStep({ onDone }: { onDone: (info: string) => void }) {
  const styles = useStyles(makeAuthStyles);
  const email = useRecovery((s) => s.email);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const { busy, error, run } = useTask();

  const problem = password ? passwordProblem(password, email) : null;
  const mismatch = again.length > 0 && again !== password;
  const ok = !!password && !problem && again === password;
  const submit = () =>
    ok &&
    void run(async () => {
      const { signedIn } = await setNewPassword(password);
      // Önce bilgi, sonra kapanış: giriş ekranı açılırken mesaj hazır olsun.
      if (!signedIn) onDone('Şifren değişti. Yeni şifrenle giriş yap.');
      finishRecovery();
    });

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Yeni şifre</Text>
      <Text style={styles.text}>
        En az {MIN_PASSWORD} karakter, en az bir harf ve bir rakam. Diğer cihazlardaki oturumların kapanır.
      </Text>
      <PasswordInput
        value={password}
        onChangeText={setPassword}
        placeholder="Yeni şifre"
        autoComplete="new-password"
        textContentType="newPassword"
        autoFocus
      />
      <PasswordInput
        value={again}
        onChangeText={setAgain}
        placeholder="Yeni şifre (tekrar)"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <AuthMessage error={problem ?? (mismatch ? 'Şifreler aynı değil.' : error)} />
      <AuthButton label="Şifreyi kaydet" busy={busy} disabled={!ok} onPress={submit} />
      <TextLink label="Vazgeç" onPress={cancelRecovery} disabled={busy} />
    </View>
  );
}
