// Giriş ve şifre sıfırlama ekranlarının ortak parçaları.

import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { useStyles, useTheme } from '@/theme/theme-context';

export function AuthInput(props: TextInputProps) {
  const t = useTheme();
  const styles = useStyles(makeAuthStyles);
  return (
    <TextInput
      placeholderTextColor={t.textFaint}
      autoCapitalize="none"
      autoCorrect={false}
      accessibilityLabel={props.placeholder}
      {...props}
      style={[styles.input, props.style]}
    />
  );
}

export function PasswordInput(props: TextInputProps) {
  const styles = useStyles(makeAuthStyles);
  const [shown, setShown] = useState(false);
  return (
    <View>
      <AuthInput {...props} secureTextEntry={!shown} style={styles.inputWithButton} />
      <Pressable
        onPress={() => setShown((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={shown ? 'Şifreyi gizle' : 'Şifreyi göster'}
        style={styles.reveal}>
        <Text style={styles.linkText}>{shown ? 'Gizle' : 'Göster'}</Text>
      </Pressable>
    </View>
  );
}

export function AuthButton({
  label,
  onPress,
  busy,
  disabled,
  ghost,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  ghost?: boolean;
}) {
  const t = useTheme();
  const styles = useStyles(makeAuthStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityRole="button"
      accessibilityState={{ busy: !!busy, disabled: !!(busy || disabled) }}
      style={[styles.btn, ghost ? styles.btnGhost : styles.btnPrimary, (busy || disabled) && { opacity: 0.5 }]}>
      {busy ? (
        <ActivityIndicator color={ghost ? t.text : t.onAccent} />
      ) : (
        <Text style={ghost ? styles.btnGhostText : styles.btnPrimaryText}>{label}</Text>
      )}
    </Pressable>
  );
}

export function TextLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const styles = useStyles(makeAuthStyles);
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={[styles.link, disabled && { opacity: 0.6 }]}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

/** Hata ve bilgi satırı; ekran okuyucu anında okur. */
export function AuthMessage({ error, info }: { error?: string | null; info?: string | null }) {
  const styles = useStyles(makeAuthStyles);
  const text = error || info;
  return text ? (
    <Text accessibilityLiveRegion="polite" role={error ? 'alert' : 'status'} style={error ? styles.error : styles.info}>
      {text}
    </Text>
  ) : null;
}

export const makeAuthStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      padding: S.lg,
      borderRadius: t.r.lg,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      gap: S.md,
      ...t.panel(),
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    tabs: { flexDirection: 'row', gap: S.sm },
    tab: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 44,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
    },
    tabText: { color: t.textDim, fontWeight: '700', fontSize: 14 },
    dot: { width: 8, height: 8, borderRadius: t.round(4) },
    title: { color: t.text, fontSize: 16, fontWeight: '800' },
    text: { color: t.textDim, fontSize: 13, lineHeight: 18 },
    strong: { color: t.text, fontWeight: '700' },
    error: { color: t.danger, fontSize: 13, lineHeight: 18 },
    info: { color: t.primary, fontSize: 13, lineHeight: 18, fontWeight: '600' },
    input: {
      backgroundColor: t.well,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      color: t.text,
      fontSize: 16,
      paddingHorizontal: S.lg,
      paddingVertical: 12,
    },
    inputWithButton: { paddingRight: 84 },
    reveal: { position: 'absolute', right: 0, top: 0, bottom: 0, paddingHorizontal: S.lg, justifyContent: 'center' },
    code: { fontSize: 26, fontWeight: '800', letterSpacing: 8, textAlign: 'center', fontVariant: ['tabular-nums'] },
    btn: { flexGrow: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S.md, borderRadius: t.r.md },
    btnPrimary: { backgroundColor: t.accent, ...t.raised(t.accentDeep) },
    btnPrimaryText: { color: t.onAccent, fontWeight: '800', fontSize: 15 },
    btnGhost: { backgroundColor: t.surface2 },
    btnGhostText: { color: t.text, fontWeight: '700', fontSize: 15 },
    link: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
    linkText: { color: t.primary, fontWeight: '700', fontSize: 14 },
  });
