// Açma-kapama anahtarı. Piksel görünümde köşeli; klasikte sistemin anahtarı.

import { Platform, Pressable, StyleSheet, Switch as SystemSwitch, View } from 'react-native';

import type { Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { useStyles, useTheme } from '@/theme/theme-context';

interface Props {
  value: boolean;
  onValueChange: (v: boolean) => void;
  accessibilityLabel?: string;
  trackColor?: { true?: string; false?: string };
  thumbColor?: string;
  disabled?: boolean;
}

/** react-native-web açık konumdaki düğmeyi ayrı bir özellikle boyar. */
const WEB_THUMB = Platform.OS === 'web' ? ({ activeThumbColor: '#fff' } as object) : null;

export function Switch({ value, onValueChange, accessibilityLabel, trackColor, thumbColor, disabled }: Props) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  if (t.look === 'classic') {
    return (
      <SystemSwitch
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={accessibilityLabel}
        trackColor={trackColor}
        thumbColor={thumbColor}
        disabled={disabled}
        {...WEB_THUMB}
      />
    );
  }
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onValueChange(!value);
      }}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, t.look === 'glass' && styles.capsule, value && styles.on, disabled && { opacity: 0.4 }]}>
      <View style={[styles.thumb, value && styles.thumbOn, t.look === 'glass' && styles.round]} />
    </Pressable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    track: { width: 52, height: 30, padding: 3, justifyContent: 'center', backgroundColor: t.surface2, borderWidth: t.edge(2), borderColor: t.textFaint },
    on: { backgroundColor: t.primary, borderColor: t.primaryDeep },
    capsule: { borderRadius: t.r.pill, borderColor: t.border },
    round: { borderRadius: t.r.pill, backgroundColor: '#FFFFFF' },
    thumb: { width: 20, height: 20, backgroundColor: t.textDim },
    thumbOn: { alignSelf: 'flex-end', backgroundColor: t.mode === 'day' ? '#FFFFFF' : t.bg },
  });
