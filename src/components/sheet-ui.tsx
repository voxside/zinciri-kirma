// Tüm açılır panellerin ortak kapatma parçaları: sağ üstte X, altta "Vazgeç".
// Arka plana dokunma ve ESC, panellerin kendi Modal onRequestClose'u ile aynı yere gider.

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { useStyles, useTheme } from '@/theme/theme-context';
import { CloseIcon } from './icons';

/** Panel, çentiğin/durum çubuğunun altında başlasın; X her zaman erişilebilir kalsın. */
export const sheetTop = (insetTop: number) => ({ marginTop: insetTop + S.lg, flexShrink: 1 });

export function SheetHeader({
  title,
  onClose,
  right,
  children,
}: {
  title?: string;
  onClose: () => void;
  right?: ReactNode;
  /** Başlık yerine özel içerik */
  children?: ReactNode;
}) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.row}>
      <View style={styles.titleWrap}>{children ?? <Text style={styles.title}>{title}</Text>}</View>
      {right}
      <Pressable
        onPress={() => {
          haptic.tap();
          onClose();
        }}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Kapat"
        style={({ pressed }) => [styles.close, pressed && { opacity: 0.6 }]}>
        <CloseIcon size={18} color={t.text} />
      </Pressable>
    </View>
  );
}

export function CancelButton({ onPress, label = 'Vazgeç', grow }: { onPress: () => void; label?: string; grow?: boolean }) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="button"
      style={({ pressed }) => [styles.cancel, grow && { flex: 1 }, pressed && { opacity: 0.6 }]}>
      <Text style={styles.cancelText}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 44 },
    titleWrap: { flex: 1, minWidth: 0 },
    title: { color: t.text, ...t.type.title },
    close: {
      width: 44,
      height: 44,
      borderRadius: t.round(22),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surface2,
    },
    cancel: {
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: S.md,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      backgroundColor: t.surface,
      ...t.panel(),
    },
    cancelText: { color: t.text, fontSize: 15, fontWeight: '700' },
  });
