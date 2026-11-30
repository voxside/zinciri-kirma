import { createContext, type ReactNode, useContext, useMemo } from 'react';

import { THEMES, type Theme, type ThemeMode, themeModeAt } from '@/constants/theme';
import { useAppNow } from '@/lib/app-time';
import { type AccentId, ACCENTS, type PrimaryId, PRIMARIES, type Tint, tintHex } from '@/shared/palette';
import { usePrefs } from '@/store/settings-store';

const ThemeCtx = createContext<Theme>(THEMES.night);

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

function buildTheme(mode: ThemeMode, primary: string, accent: string): Theme {
  const base = THEMES[mode];
  const p = primaryTint(primary);
  const a = accentTint(accent);
  const theme = { ...base, tint: p };
  for (const k of PRIMARY_KEYS) theme[k] = tintHex(base[k], p);
  for (const k of ACCENT_KEYS) theme[k] = tintHex(base[k], a);
  return theme;
}

/** Kişisel renklerle, saate (Test Paneli dahil) ya da seçime göre gündüz/akşam temasını sağlar. */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const now = useAppNow();
  const { themeMode, primary, accent } = usePrefs();
  const mode = themeMode === 'auto' ? themeModeAt(new Date(now)) : themeMode;
  const theme = useMemo(() => buildTheme(mode, primary, accent), [mode, primary, accent]);
  return <ThemeCtx.Provider value={theme}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);

/** Temaya bağlı StyleSheet: `const styles = useStyles(makeStyles)` */
export function useStyles<T>(factory: (t: Theme) => T): T {
  const t = useTheme();
  return useMemo(() => factory(t), [factory, t]);
}
