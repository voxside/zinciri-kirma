import { TabList, type TabListProps, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import type { ReactNode } from 'react';
import { Pressable, type PressableProps, StyleSheet, Text, View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { useStyles, useTheme } from '@/theme/theme-context';
import { BookIcon, CalendarIcon, GrowthIcon, LinkIcon, ListIcon } from './icons';

type IconFn = (color: string) => ReactNode;

// 5 sekme (iOS'un önerdiği üst sınır). Notlar'ın adresi eski bağlantılar bozulmasın diye /memory kaldı.
const TABS: { name: string; href: '/' | '/lists' | '/calendar' | '/interests' | '/memory'; label: string; icon: IconFn }[] = [
  { name: 'today', href: '/', label: 'Bugün', icon: (c) => <LinkIcon size={23} color={c} /> },
  { name: 'lists', href: '/lists', label: 'Listeler', icon: (c) => <ListIcon size={23} color={c} /> },
  { name: 'calendar', href: '/calendar', label: 'Takvim', icon: (c) => <CalendarIcon size={23} color={c} /> },
  { name: 'interests', href: '/interests', label: 'Gelişim', icon: (c) => <GrowthIcon size={23} color={c} /> },
  { name: 'memory', href: '/memory', label: 'Notlar', icon: (c) => <BookIcon size={22} color={c} /> },
];

/** Alt menüde düğmesi olmayan sayfalar: Koç (Gelişim'den), Ayarlar (ana ekrandaki dişliden), Kestirmeler (Ayarlar'dan). */
const HIDDEN: { name: string; href: '/coach' | '/settings' | '/shortcuts' | '/friends' }[] = [
  { name: 'coach', href: '/coach' },
  { name: 'settings', href: '/settings' },
  { name: 'shortcuts', href: '/shortcuts' },
  { name: 'friends', href: '/friends' },
];

const Nothing = () => null;

/** Tek elle kullanım için alt menü (tüm platformlarda aynı görünüm). */
export function AppTabs() {
  const styles = useStyles(makeStyles);
  return (
    <Tabs style={styles.root}>
      <TabSlot style={styles.slot} />
      <TabList asChild>
        <TabBar>
          {TABS.map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <TabButton icon={tab.icon}>{tab.label}</TabButton>
            </TabTrigger>
          ))}
          {HIDDEN.map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <Nothing />
            </TabTrigger>
          ))}
        </TabBar>
      </TabList>
    </Tabs>
  );
}

// TabList kendi stil dizisini çocuğa geçirir; burada kendi stilimizle eziyoruz.
function TabBar({ children, style: _ignored, ...props }: TabListProps) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  return (
    <View {...(props as ViewProps)} style={{ ...styles.bar, paddingBottom: Math.max(insets.bottom, S.sm) }}>
      {children}
    </View>
  );
}

function TabButton({ children, isFocused, icon, onPress, ...props }: TabTriggerSlotProps & { icon: IconFn }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  // Turkuaz = uygulamanın karakteri; seçili sekme turkuaz.
  const color = isFocused ? t.primary : t.textDim; // textFaint arka plan üstünde okunmuyordu
  return (
    <Pressable
      // expo-router/ui'nin ref tipi RN 0.88'in yeni ref tipleriyle henüz uyumlu değil.
      {...(props as PressableProps)}
      onPress={(e) => {
        if (!isFocused) haptic.tap();
        onPress?.(e);
      }}
      style={[styles.tab, isFocused && t.look === 'pixel' && styles.tabOn]}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}>
      {icon(color)}
      <Text style={[styles.tabLabel, { color }]}>{children}</Text>
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: t.screen },
  slot: { flex: 1 },
  bar: {
    flexDirection: 'row',
    backgroundColor: t.surface,
    borderTopWidth: t.edge(1),
    borderTopColor: t.border,
    paddingTop: t.look === 'pixel' ? 0 : S.sm,
    ...(t.look === 'glass' ? { marginBottom: S.sm, borderWidth: t.edge(1), borderColor: t.border, borderRadius: t.r.xl, width: '94%' as const, maxWidth: 560, alignSelf: 'center' as const, ...t.panel() } : {}),
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingTop: t.look === 'pixel' ? S.sm + 2 : 4, paddingBottom: 4 },
  // Seçili sekme: üstte blok çizgi ve hafif zemin
  tabOn: { backgroundColor: t.primarySoft, boxShadow: `inset 0px 3px 0px ${t.primary}` },
  tabLabel: { fontSize: 11, fontWeight: '800' },
});
