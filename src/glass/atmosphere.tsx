// iOS/Android: atmosferin düz hali. Asıl katman web'dedir: atmosphere.web.tsx

import { StyleSheet, View } from 'react-native';

import { useAppNow } from '@/lib/app-time';
import { atmosphereAt } from '@/shared/atmosphere';
import { skyMinute } from '@/shared/sky';
import { useTheme } from '@/theme/theme-context';

export function Atmosphere() {
  const t = useTheme();
  const d = new Date(useAppNow());
  const { tone } = atmosphereAt(skyMinute(d.getHours() * 60 + d.getMinutes(), t.mode));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {tone.map((c, i) => (
        <View key={i} style={{ flex: 1, backgroundColor: c }} />
      ))}
    </View>
  );
}
