import { createContext, type ReactNode, useContext, useMemo } from 'react';

import { Platform } from 'react-native';

import { type Look, makeSkin, PIXEL_TONES } from '@/constants/skin';
import { THEMES, type Theme, type ThemeMode, themeModeAt } from '@/constants/theme';
import { useAppNow } from '@/lib/app-time';
import { type AccentId, ACCENTS, type PrimaryId, PRIMARIES, type Tint, tintHex } from '@/shared/palette';
import { usePrefs } from '@/store/settings-store';

// Yerelde yazı ailesi tek ad olmalı; web'de skin.ts'teki sıralı liste kullanılır.
const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: undefined });

export const primaryTint = (id: string): Tint => PRIMARIES[id as PrimaryId] ?? PRIMARIES.turkuaz;
export const accentTint = (id: string): Tint => ACCENTS[id as AccentId] ?? ACCENTS.turuncu;

const PRIMARY_KEYS = [
  'bg',
  'surface',
  'surface2',
  'border',
  'text',
  'textDim',
  'textFaint',
  'primary',
  'primaryDeep',
  'primarySoft',
] as const;
const ACCENT_KEYS = ['accent', 'accentDeep'] as const;

function buildTheme(mode: ThemeMode, primary: string, accent: string, look: Look, scenery: boolean): Theme {
  const base = THEMES[mode];
  const p = primaryTint(primary);
  const a = accentTint(accent);
  const tones = PIXEL_TONES[mode];
  const skin = makeSkin(look, { lit: tintHex(tones.lit, p), shade: tintHex(tones.shade, p), drop: tintHex(tones.drop, p) }, MONO);
  const theme: Theme = { ...base, ...skin, tint: p, scenery: scenery && look === 'pixel', screen: base.bg };
  for (const k of PRIMARY_KEYS) theme[k] = tintHex(base[k], p);
  for (const k of ACCENT_KEYS) theme[k] = tintHex(base[k], a);
  // Piksel kenarlar daha belirgin: panelin sınırı renkle de okunur.
  if (look === 'pixel') theme.border = tintHex(tones.border, p);
  theme.screen = theme.scenery ? 'transparent' : theme.bg;
  return theme;
}

const ThemeCtx = createContext<Theme>(buildTheme('night', 'turkuaz', 'turuncu', 'pixel', false));

/** Kişisel renklerle, saate (Test Paneli dahil) ya da seçime göre gündüz/akşam temasını sağlar. */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const now = useAppNow();
  const { themeMode, primary, accent, look, scenery } = usePrefs();
  const mode = themeMode === 'auto' ? themeModeAt(new Date(now)) : themeMode;
  const theme = useMemo(() => buildTheme(mode, primary, accent, look, scenery), [mode, primary, accent, look, scenery]);
  return <ThemeCtx.Provider value={theme}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);

/** Temaya bağlı StyleSheet: `const styles = useStyles(makeStyles)` */
export function useStyles<T>(factory: (t: Theme) => T): T {
  const t = useTheme();
  return useMemo(() => factory(t), [factory, t]);
}
