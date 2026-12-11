// Ayarlar → Akşam hatırlatması (20:00, bugünkü görevler bitmediyse). Değer profiles.evening_reminder_enabled'da durur;
// gönderimi sunucu yapar (api/cron/evening-reminder.ts). Bildirim izni yoksa hatırlatma da gelmez; bu kart onu söyler.

import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Switch } from '@/components/switch';
import { S, type Theme } from '@/constants/theme';
import { useAccountGate } from '@/lib/account-gate';
import { readEveningReminder, usePushState, writeEveningReminder } from '@/lib/push-notifications';
import { useStyles } from '@/theme/theme-context';

export function ReminderCard() {
  const styles = useStyles(makeStyles);
  const member = useAccountGate((s) => s.session === 'member');
  const { state } = usePushState();
  const [on, setOn] = useState<boolean | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!member) return;
    let live = true;
    readEveningReminder().then((v) => live && setOn(v));
    return () => {
      live = false;
    };
  }, [member]);

  if (!member || on === null) return null;
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Akşam hatırlatması</Text>
          <Text style={styles.text}>Saat 20:00’de bugünkü görevlerin bitmediyse zincirin için haber verir.</Text>
        </View>
        <Switch
          value={on}
          onValueChange={async (v) => {
            setOn(v);
            setErr('');
            if (!(await writeEveningReminder(v))) {
              setOn(!v);
              setErr('Kaydedilemedi. Tekrar dene.');
            }
          }}
          accessibilityLabel="Akşam hatırlatması"
        />
      </View>
      {on && state && state !== 'on' ? <Text style={styles.note}>Hatırlatma için bu cihazda bildirimleri aç (Arkadaşlar → Bildirimler).</Text> : null}
      {err ? (
        <Text style={styles.error} accessibilityRole="alert">
          {err}
        </Text>
      ) : null}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: { gap: S.sm, padding: S.lg, borderRadius: t.r.lg, backgroundColor: t.surface, borderWidth: t.edge(1), borderColor: t.border, ...t.panel() },
    row: { flexDirection: 'row', alignItems: 'center', gap: S.md },
    title: { color: t.text, fontSize: 15, fontWeight: '800' },
    text: { color: t.textDim, fontSize: 13, lineHeight: 17, marginTop: 3 },
    note: { color: t.textDim, fontSize: 13, lineHeight: 18, fontStyle: 'italic' },
    error: { color: t.danger, fontSize: 13, fontWeight: '700' },
  });
