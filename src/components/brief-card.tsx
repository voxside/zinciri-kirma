// Sabah brifingi: ana ekranda tek satırlık şerit, dokununca kaydırılabilir panel.
// Metin ne kadar uzun olursa olsun zincir sahnesini itmez.

import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { type DayEvent, refreshBrief, useBriefStore } from '@/lib/brief';
import { dayKey, formatLongDate, formatTime } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { useStyles, useTheme } from '@/theme/theme-context';
import { SheetHeader, sheetTop } from './sheet-ui';
import { ChevronIcon } from './icons';

function eventTime(e: DayEvent, day: string): string {
  if (e.all_day) return 'Tüm gün';
  const start = new Date(e.starts_at);
  const end = e.ends_at ? new Date(e.ends_at) : null;
  // Önceki günden sarkan / ertesi güne taşan etkinlikte o ucun saati yazılmaz.
  const from = dayKey(start) < day ? '…' : formatTime(start);
  if (!end) return from;
  return `${from}–${dayKey(end) > day ? '…' : formatTime(end)}`;
}

export function BriefCard({ today }: { today: string }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { day, brief, events, fetchedAt, loading, error } = useBriefStore();
  const [openDay, setOpenDay] = useState<string | null>(null);
  const open = openDay === today;

  if (day !== today || (!brief && events.length === 0)) return null;

  const title = brief?.headline ?? `Bugün ${events.length} takvim etkinliğin var`;
  const stamp = (iso: string) => formatTime(new Date(iso));
  const close = () => setOpenDay(null);

  return (
    <>
      <Pressable
        onPress={() => {
          haptic.tap();
          setOpenDay(today);
          void refreshBrief(today);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Günün brifingi: ${title}`}
        accessibilityHint="Dokun: tamamını oku"
        style={({ pressed }) => [styles.card, pressed && { backgroundColor: t.surface2 }]}>
        <Text style={styles.kicker}>{brief ? 'Brifing' : 'Takvim'}</Text>
        <Text style={styles.headline} numberOfLines={1}>
          {title}
        </Text>
        <ChevronIcon />
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
        <View style={styles.flex}>
          <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Kapat" />
          <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.lg }]}>
            <SheetHeader
              onClose={close}
              right={
              <Pressable
                onPress={() => {
                  haptic.tap();
                  void refreshBrief(today);
                }}
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel="Brifingi yenile"
                style={styles.refresh}>
                {loading ? <ActivityIndicator size="small" color={t.primary} /> : <Text style={styles.refreshText}>Yenile</Text>}
              </Pressable>
              }>
              <Text style={styles.kicker}>Günün brifingi</Text>
              <Text style={styles.date}>{formatLongDate(today)}</Text>
            </SheetHeader>

            <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
              {brief ? (
                <>
                  <Text style={styles.sheetHeadline}>{brief.headline}</Text>
                  <Text style={styles.body} selectable>
                    {brief.body}
                  </Text>
                </>
              ) : (
                <Text style={styles.body}>Bugünün brifingi henüz yazılmadı.</Text>
              )}

              {events.length > 0 ? (
                <View style={styles.events}>
                  <Text style={styles.sectionTitle}>Takvim</Text>
                  {events.map((e) => (
                    <View key={e.id} style={styles.event}>
                      <Text style={styles.eventTime}>{eventTime(e, today)}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.eventTitle}>{e.title}</Text>
                        {e.location ? <Text style={styles.eventPlace}>{e.location}</Text> : null}
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
            </ScrollView>

            <Text style={[styles.foot, error && { color: t.danger }]}>
              {error ??
                [brief && `Yazıldı ${stamp(brief.updatedAt)}`, fetchedAt && `Son kontrol ${stamp(fetchedAt)}`]
                  .filter(Boolean)
                  .join(' · ')}
            </Text>
          </View>
        </View>
      </Modal>
    </>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: S.sm,
      marginHorizontal: S.lg,
      marginTop: S.sm,
      paddingHorizontal: S.md,
      minHeight: 44,
      borderRadius: t.r.md,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      ...t.panel(),
    },
    kicker: { color: t.primary, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
    headline: { flex: 1, color: t.text, fontSize: 14, fontWeight: '700' },
    chevron: { color: t.textDim, fontSize: 20, fontWeight: '700', marginTop: -2 },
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
      maxHeight: '86%',
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
      ...t.sheet(),
    },
    handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: t.round(3), backgroundColor: t.border },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: S.md },
    date: { color: t.text, fontSize: 20, fontWeight: '800' },
    refresh: {
      minWidth: 76,
      height: 44,
      paddingHorizontal: S.md,
      borderRadius: t.r.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      ...t.panel(),
    },
    refreshText: { color: t.text, fontSize: 13, fontWeight: '700' },
    scroll: { flexShrink: 1 },
    scrollContent: { gap: S.md, paddingBottom: S.sm, paddingRight: S.md },
    sheetHeadline: { color: t.text, fontSize: 18, fontWeight: '800', lineHeight: 24 },
    body: { color: t.text, fontSize: 15, lineHeight: 23 },
    events: { gap: S.sm, marginTop: S.sm },
    sectionTitle: { color: t.textDim, fontSize: 13, fontWeight: '800' },
    event: {
      flexDirection: 'row',
      gap: S.md,
      padding: S.md,
      borderRadius: t.r.md,
      backgroundColor: t.surface,
      borderWidth: t.edge(1),
      borderColor: t.border,
      ...t.panel(),
    },
    eventTime: { color: t.primary, fontSize: 13, fontWeight: '800', width: 92, fontVariant: ['tabular-nums'] },
    eventTitle: { color: t.text, fontSize: 15, fontWeight: '700' },
    eventPlace: { color: t.textDim, fontSize: 13, marginTop: 2 },
    foot: { color: t.textDim, fontSize: 12 },
  });
