// Onarımdan sonra: kedi ve temel figürler yeniden seçilir, hikâye sıfırdan başlar.

import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { useMainCat } from '@/hooks/use-market';
import { setCreative, useCreativeOn } from '@/lib/creative';
import { haptic } from '@/lib/haptics';
import { BASE_FIGURES, type CatId } from '@/shared/figures';
import { rebuildTeam } from '@/store/settings-store';
import { useStyles } from '@/theme/theme-context';
import { SheetHeader, sheetTop } from './sheet-ui';
import { CatChoice, FigureChoice } from './team-picker';

const ALL = BASE_FIGURES.map((f) => f.id);

export function RebuildSheet({ onClose }: { onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [cat, setCat] = useState<CatId>(useMainCat());
  const [figures, setFigures] = useState<string[]>(ALL);
  const creative = useCreativeOn();
  const save = () => {
    if (creative) setCreative({ cat, placed: figures });
    else rebuildTeam(cat, figures, ALL);
    haptic.success();
    onClose();
  };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={save} statusBarTranslucent>
      <View style={styles.flex}>
        <View style={styles.backdrop} />
        <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.lg }]}>
          <SheetHeader title="Zincirin onarıldı" onClose={save} />
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.heading}>Ana karakterini seç</Text>
            <CatChoice value={cat} onChange={setCat} />
            <Text style={styles.heading}>Figürlerini zincire yerleştir</Text>
            <FigureChoice value={figures} onToggle={(id, on) => setFigures((l) => (on ? [...l, id] : l.filter((y) => y !== id)))} />
          </ScrollView>
          <Pressable onPress={save} accessibilityRole="button" style={({ pressed }) => [styles.btn, pressed && { opacity: 0.8 }]}>
            <Text style={styles.btnText}>Yeniden başla</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: t.backdrop },
    sheet: {
      backgroundColor: t.sheetBg,
      borderWidth: t.edge(1),
      borderColor: t.border,
      padding: S.lg,
      gap: S.md,
      borderTopLeftRadius: t.r.xl,
      borderTopRightRadius: t.r.xl,
      maxHeight: '92%',
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
      ...t.sheet(),
    },
    content: { gap: S.md, paddingBottom: S.sm },
    heading: { color: t.text, ...t.type.heading },
    btn: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: t.r.pill, backgroundColor: t.accent },
    btnText: { color: t.onAccent, fontSize: 16, fontWeight: '800' },
  });
