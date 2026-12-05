import { createContext, type ReactNode, useContext, useMemo } from 'react';

import { GLASS, type Look, makeSkin, PIXEL_TONES } from '@/constants/skin';
import { THEMES, type Theme, type ThemeMode, themeModeAt } from '@/constants/theme';
import { useAppNow } from '@/lib/app-time';
import { type AccentId, ACCENTS, type PrimaryId, PRIMARIES, type Tint, tintHex } from '@/shared/palette';
import { usePrefs } from '@/store/settings-store';
import { useScenery } from '@/hooks/use-scenery';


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
  const skin = makeSkin(look, { lit: tintHex(tones.lit, p), shade: tintHex(tones.shade, p), drop: tintHex(tones.drop, p) });
  const theme: Theme = { ...base, ...skin, tint: p, scenery: scenery && look === 'pixel', screen: base.bg, accentText: base.accent, sheetBg: base.bg, well: base.bg };
  for (const k of PRIMARY_KEYS) theme[k] = tintHex(base[k], p);
  for (const k of ACCENT_KEYS) theme[k] = tintHex(base[k], a);
  // Piksel kenarlar daha belirgin: panelin sınırı renkle de okunur.
  if (look === 'pixel') theme.border = tintHex(tones.border, p);
  theme.accentText = theme.accent;
  theme.sheetBg = theme.bg;
  theme.well = theme.bg;
  if (look === 'glass') {
    const g = GLASS[mode];
    theme.text = g.text;
    theme.textDim = g.textDim;
    theme.textFaint = g.textFaint;
    theme.primary = tintHex(g.primary, p);
    theme.primarySoft = `${theme.primary}2E`;
    theme.bg = g.bg;
    theme.surface = `rgba(255,255,255,${g.alpha})`;
    theme.surface2 = g.surface2;
    theme.border = g.border;
    theme.backdrop = g.backdrop;
    theme.sheetBg = g.sheet;
    theme.well = g.well;
    theme.accentText = tintHex(g.accentText, a);
    theme.course = g.course;
    theme.danger = g.danger;
    theme.cat = g.cat;
    theme.prio = g.prio;
    theme.courseSoft = mode === 'day' ? 'rgba(255,214,120,0.34)' : 'rgba(240,199,94,0.16)';
  }
  theme.screen = theme.scenery || look === 'glass' ? 'transparent' : theme.bg;
  return theme;
}

const ThemeCtx = createContext<Theme>(buildTheme('night', 'turkuaz', 'turuncu', 'pixel', false));

/** Kişisel renklerle, saate (Test Paneli dahil) ya da seçime göre gündüz/akşam temasını sağlar. */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const now = useAppNow();
  const { themeMode, primary, accent, look } = usePrefs();
  const scenery = useScenery();
  const mode = themeMode === 'auto' ? themeModeAt(new Date(now)) : themeMode;
  const theme = useMemo(() => buildTheme(mode, primary, accent, look, scenery), [mode, primary, accent, look, scenery]);
  return <ThemeCtx.Provider value={theme}>{children}</ThemeCtx.Provider>;
}

/** Karşılama, giriş ve ilk kurulum ekranları: saatten bağımsız hep koyu (akşam) tema, kişinin renkleriyle. */
export function NightThemeProvider({ children }: { children: ReactNode }) {
  const { primary, accent } = usePrefs();
  const theme = useMemo(() => buildTheme('night', primary, accent, 'glass', false), [primary, accent]);
  return <ThemeCtx.Provider value={theme}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);

/** Temaya bağlı StyleSheet: `const styles = useStyles(makeStyles)` */
export function useStyles<T>(factory: (t: Theme) => T): T {
  const t = useTheme();
  return useMemo(() => factory(t), [factory, t]);
}
