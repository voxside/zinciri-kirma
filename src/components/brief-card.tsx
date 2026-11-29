// Sabah brifingi kartı: Claude'un /api/mcp üzerinden yazdığı günün özeti.
// Yalnızca bugüne ait brifing varsa görünür; dokununca açılır/kapanır.

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { R, S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { useStyles } from '@/theme/theme-context';

type Brief = { day: string; headline: string; body: string };

export function BriefCard({ today }: { today: string }) {
  const styles = useStyles(makeStyles);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const open = openDay === today;

  useEffect(() => {
    let alive = true;
    if (!supabase) return;
    supabase
      .from('briefs')
      .select('day,headline,body')
      .eq('day', today)
      .maybeSingle()
      .then(({ data }) => {
        if (alive && data) setBrief(data as Brief);
      });
    return () => {
      alive = false;
    };
  }, [today]);

  if (!brief || brief.day !== today) return null;

  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        setOpenDay(open ? null : today);
      }}
      accessibilityRole="button"
      accessibilityLabel={open ? 'Brifingi kapat' : 'Sabah brifingini aç'}
      style={styles.card}>
      <Text style={styles.kicker}>Sabah brifingi</Text>
      <Text style={styles.headline} numberOfLines={open ? undefined : 2}>
        {brief.headline}
      </Text>
      {open && (
        <View style={styles.bodyWrap}>
          <Text style={styles.body}>{brief.body}</Text>
        </View>
      )}
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      marginHorizontal: S.lg,
      marginTop: S.sm,
      paddingHorizontal: S.lg,
      paddingVertical: S.md,
      borderRadius: R.lg,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.border,
      gap: 4,
    },
    kicker: { color: t.primary, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
    headline: { color: t.text, fontSize: 15, fontWeight: '700' },
    bodyWrap: { marginTop: S.sm, paddingTop: S.sm, borderTopWidth: 1, borderTopColor: t.border },
    body: { color: t.textDim, fontSize: 14, lineHeight: 20 },
  });
