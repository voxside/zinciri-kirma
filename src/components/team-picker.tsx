// Ücretsiz başlangıç kadrosu: iki ana karakter (su perisi) ve beş temel ilgi alanı figürü. Market ve onarım sonrası aynı parçayı kullanır.

import { Pressable, StyleSheet, Text, View } from 'react-native';

import { S, type Theme } from '@/constants/theme';
import { PetArt } from '@/glass/creatures';
import { WaterSprite } from '@/glass/sea-art';
import { haptic } from '@/lib/haptics';
import { BASE_FIGURES, type CatId, MAIN_CATS, SYNERGY, TAG_LABEL } from '@/shared/figures';
import type { Species } from '@/shared/pets';
import { useStyles } from '@/theme/theme-context';

export const x = (n: number) => `${n.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}x`;
export const synergyText = (tag?: string) => (tag ? `${TAG_LABEL[tag]} eşleşmesi +${x(SYNERGY)}` : '');

export function CatChoice({ value, onChange }: { value: CatId; onChange: (id: CatId) => void }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {MAIN_CATS.map((c) => {
        const on = c.id === value;
        return (
          <Pressable
            key={c.id}
            onPress={() => {
              haptic.tap();
              onChange(c.id);
            }}
            accessibilityRole="radio"
            aria-checked={on}
            accessibilityLabel={`${c.name}, ${c.label}, ücretsiz`}
            style={({ pressed }) => [styles.card, styles.wide, on && styles.on, pressed && { opacity: 0.8 }]}>
            <WaterSprite mood="happy" size={72} girl={c.sex === 'kiz'} />
            <Text style={styles.name}>{c.name}</Text>
            <Text style={styles.sub}>{c.label}</Text>
            <Text style={styles.free}>{on ? 'Seçili' : 'Ücretsiz'} · 1,0x</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function FigureChoice({ value, onToggle }: { value: readonly string[]; onToggle: (id: string, on: boolean) => void }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.grid}>
      {BASE_FIGURES.map((f) => {
        const on = value.includes(f.id);
        return (
          <Pressable
            key={f.id}
            onPress={() => {
              haptic.tap();
              onToggle(f.id, !on);
            }}
            accessibilityRole="checkbox"
            aria-checked={on}
            accessibilityLabel={`${f.name}, ${TAG_LABEL[f.tag]}, ücretsiz, 1,0x kazanç, ${synergyText(f.tag)}`}
            style={({ pressed }) => [styles.card, on && styles.on, pressed && { opacity: 0.8 }]}>
            <PetArt pet={{ kind: { species: f.tag as Species, variant: 0 }, mood: 'happy' }} px={4} />
            <Text style={styles.name}>{f.name}</Text>
            <Text style={styles.sub}>{TAG_LABEL[f.tag]}</Text>
            <Text style={styles.free}>1,0x · +{x(SYNERGY)}</Text>
            <Text style={styles.state}>{on ? 'Zincirde' : 'Yerleştir'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    card: {
      flexGrow: 1,
      flexBasis: 96,
      maxWidth: 180,
      alignItems: 'center',
      gap: 2,
      padding: S.sm,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      backgroundColor: t.surface,
      ...t.panel(),
    },
    wide: { flexBasis: 140, maxWidth: 260 },
    on: { borderColor: t.primary, backgroundColor: t.primarySoft },
    name: { color: t.text, fontSize: 15, fontWeight: '800' },
    sub: { color: t.textDim, fontSize: 12, fontWeight: '600', textAlign: 'center' },
    free: { color: t.accentText, fontSize: 12, fontWeight: '800' },
    state: { color: t.text, fontSize: 12, fontWeight: '800', marginTop: 2 },
  });
