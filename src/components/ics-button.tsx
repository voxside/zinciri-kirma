// Takvime ekle (.ics): Apple ve Google Takvim'in açtığı dosyayı indirir.

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { downloadICSFile, type IcsResult } from '@/lib/ics';
import type { IcsEvent } from '@/shared/ics';
import { useStyles, useTheme } from '@/theme/theme-context';
import { CalendarIcon, CheckIcon } from './icons';

const DONE: Record<IcsResult, string> = { ok: 'Takvim dosyası hazır', empty: 'Önce tarih ve ad gir', failed: 'Dosya oluşturulamadı' };

/** `events` dokunulunca hesaplanır. icon: yalnızca simge */
export function IcsButton({ name, events, icon, label = 'Takvime ekle (.ics)' }: { name: string; events: () => IcsEvent[]; icon?: boolean; label?: string }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const [result, setResult] = useState<IcsResult | null>(null);
  useEffect(() => {
    if (!result) return;
    const id = setTimeout(() => setResult(null), 2600);
    return () => clearTimeout(id);
  }, [result]);
  const press = () => {
    haptic.tap();
    void downloadICSFile(name, events()).then(setResult);
  };
  return (
    <Pressable
      onPress={press}
      hitSlop={icon ? 6 : 0}
      accessibilityRole="button"
      accessibilityLabel={`${name}: takvime ekle, ics dosyası`}
      style={({ pressed }) => [icon ? styles.icon : styles.btn, pressed && { opacity: 0.7 }]}>
      {result === 'ok' ? <CheckIcon size={16} color={t.primary} /> : <CalendarIcon size={icon ? 16 : 18} color={t.primary} />}
      {icon ? null : (
        <Text style={[styles.text, result && result !== 'ok' && { color: t.danger }]} accessibilityLiveRegion="polite">
          {result ? DONE[result] : label}
        </Text>
      )}
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    btn: {
      minHeight: 46,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: S.sm,
      paddingHorizontal: S.md,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      backgroundColor: t.surface,
      ...t.panel(),
    },
    text: { color: t.text, fontSize: 14, fontWeight: '800' },
    icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: t.round(22), backgroundColor: t.surface2 },
  });
