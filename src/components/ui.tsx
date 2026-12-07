import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { allowAction } from '@/lib/guest-guard';
import { haptic } from '@/lib/haptics';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { TaskCategory } from '@/types/models';
import { BackIcon, BriefcaseIcon, CartIcon, ListIcon, PhoneIcon, PlusIcon } from './icons';

export function CategoryIcon({ category, size = 16, color }: { category: TaskCategory; size?: number; color?: string }) {
  const t = useTheme();
  const c = color ?? t.cat[category];
  if (category === 'shopping') return <CartIcon size={size} color={c} />;
  if (category === 'call') return <PhoneIcon size={size} color={c} />;
  if (category === 'project') return <BriefcaseIcon size={size} color={c} />;
  return <ListIcon size={size} color={c} />;
}

interface SegmentedProps<T extends string> {
  options: { value: T; label: string; color?: string; icon?: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  style?: ViewStyle;
  /** Eşit genişlik yerine yazının uzunluğuna göre paylaştır (uzun etiketler dar ekranda kesilmesin). */
  fit?: boolean;
  /** Dar ekran: daha küçük yazı, daha az boşluk (çok sekmeli seçimler kesilmesin) */
  small?: boolean;
}

export function Segmented<T extends string>({ options, value, onChange, style, fit, small }: SegmentedProps<T>) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.segment, style]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              haptic.tap();
              onChange(o.value);
            }}
            style={[styles.segmentItem, fit && styles.segmentFit, small && styles.segmentSmall, active && { backgroundColor: t.surface2, borderColor: o.color ?? t.border }]}>
            {o.icon}
            <Text style={[styles.segmentText, small && styles.segmentTextSmall, active && { color: o.color ?? t.text }]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, color, icon }: { label: string; color?: string; icon?: ReactNode }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const c = color ?? t.textDim;
  return (
    <View style={[styles.chip, { borderColor: c + '55' }]}>
      {icon}
      <Text style={[styles.chipText, { color: c }]}>{label}</Text>
    </View>
  );
}

/**
 * Sağ alttaki + düğmesi. Telefonda ekranın köşesinde; geniş ekranda (masaüstü) ekranın en sağına kaçmaz,
 * ortalanan içeriğin sağ kenarına hizalanır. maxWidth, ekranın içerik genişliğiyle aynı olmalı.
 */
export function Fab({
  onPress,
  label = 'Yeni görev ekle',
  maxWidth = MaxContentWidth,
  bottom,
}: {
  onPress: () => void;
  label?: string;
  maxWidth?: number;
  /** Alttan uzaklık; ana ekranda görev şeridinin üstü */
  bottom?: number;
}) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.fabRow, bottom !== undefined && { bottom }]} pointerEvents="box-none">
      <View style={[styles.fabLane, { maxWidth }]} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => {
            haptic.tap();
            // Hesapsız kişi formu doldurmadan kayıt penceresine gider (yazdığı boşa gitmesin).
            if (allowAction()) onPress();
          }}
          style={({ pressed }) => [styles.fab, pressed && { transform: [{ scale: 0.94 }] }]}>
          <PlusIcon size={28} color={t.onAccent} strokeWidth={3} />
        </Pressable>
      </View>
    </View>
  );
}

/** Sekme olmayan sayfaların (Ayarlar, Koç) başındaki geri bağlantısı. */
export function BackLink({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      hitSlop={10}
      accessibilityRole="link"
      accessibilityLabel={`Geri: ${label}`}
      style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}>
      <BackIcon size={16} color={t.primary} />
      <Text style={styles.backText}>{label}</Text>
    </Pressable>
  );
}

export function SectionTitle({ children, right }: { children: string; right?: ReactNode }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle}>{children}</Text>
      {right}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
  segment: {
    flexDirection: 'row',
    backgroundColor: t.surface,
    borderRadius: t.r.md,
    padding: 4,
    gap: 4,
    borderWidth: t.edge(1),
    borderColor: t.border,
    ...t.sunken(),
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: t.r.sm,
    borderWidth: t.edge(1),
    borderColor: 'transparent',
  },
  segmentFit: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', gap: 4, paddingHorizontal: 4 },
  segmentText: { color: t.textDim, fontSize: 13, fontWeight: '800', flexShrink: 1 },
  segmentSmall: { paddingHorizontal: 2, gap: 2 },
  segmentTextSmall: { fontSize: 11.5, letterSpacing: -0.2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: t.r.pill,
    borderWidth: t.edge(1),
  },
  chipText: { fontSize: 11, fontWeight: '700' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 4 },
  backText: { color: t.primary, fontSize: 15, fontWeight: '800' },
  fabRow: { position: 'absolute', left: 0, right: 0, bottom: S.lg, alignItems: 'center' },
  fabLane: { width: '100%', alignItems: 'flex-end', paddingHorizontal: S.lg },
  fab: {
    width: 60,
    height: 60,
    borderRadius: t.round(30),
    backgroundColor: t.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...t.step(4),
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: S.xl,
    marginBottom: S.sm,
  },
  sectionTitle: {
    color: t.primary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
});
