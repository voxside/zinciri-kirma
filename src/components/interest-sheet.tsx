// İlgi alanı ekleme / düzenleme formu.

import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { formatMinutes, MAX_TARGET_MIN, targetFor, weekStart } from '@/shared/interests';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { Interest } from '@/types/models';
import { Chip } from './pickers';
import { CancelButton, SheetHeader, sheetTop } from './sheet-ui';

const CATEGORIES = ['Tasarım', 'Müzik', 'Moda & tekstil', 'Yazılım', 'Dil', 'Spor', 'Girişim'];
const PRESETS = [0, 60, 120, 180, 300];

export function InterestSheet({ target, onClose }: { target: { interest?: Interest } | null; onClose: () => void }) {
  return target ? <InterestForm key={target.interest?.id ?? 'new'} interest={target.interest} onClose={onClose} /> : null;
}

function InterestForm({ interest, onClose }: { interest?: Interest; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const today = useAppStore((s) => s.today);
  const add = useAppStore((s) => s.addInterest);
  const update = useAppStore((s) => s.updateInterest);
  const remove = useAppStore((s) => s.deleteInterest);
  const currentTarget = interest ? targetFor(interest.targets, weekStart(today)) : 120;

  const [name, setName] = useState(interest?.name ?? '');
  const [category, setCategory] = useState(interest?.category ?? '');
  const [vision, setVision] = useState(interest?.vision ?? '');
  const [hours, setHours] = useState(String(Math.floor(currentTarget / 60)));
  const [mins, setMins] = useState(String(currentTarget % 60));
  const [confirm, setConfirm] = useState(false);

  const targetMin = (Number(hours) || 0) * 60 + (Number(mins) || 0);
  const problem = !name.trim() ? 'Alanın adını yaz.' : targetMin > MAX_TARGET_MIN ? 'Haftalık hedef en fazla 80 saat olabilir.' : null;
  const setTarget = (min: number) => {
    setHours(String(Math.floor(min / 60)));
    setMins(String(min % 60));
  };

  const save = () => {
    if (problem) return;
    const fields = { name: name.trim(), category: category.trim(), vision: vision.trim() };
    if (interest) update(interest.id, { ...fields, targetMin: targetMin === currentTarget ? undefined : targetMin });
    else add({ ...fields, targetMin });
    haptic.complete();
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat" />
        <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.lg }]}>
          <SheetHeader title={interest ? 'İlgi alanını düzenle' : 'Yeni ilgi alanı'} onClose={onClose} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
            <Field label="Alan adı">
              <Input value={name} onChangeText={setName} maxLength={60} autoFocus={!interest} placeholder="Örn. Takı tasarımı" accessibilityLabel="Alan adı" />
            </Field>
            <Field label="Kategori">
              <View style={styles.chips}>
                {CATEGORIES.map((c) => (
                  <Chip key={c} label={c} active={category === c} onPress={() => setCategory(category === c ? '' : c)} />
                ))}
              </View>
              <Input value={category} onChangeText={setCategory} maxLength={40} placeholder="Ya da kendin yaz" accessibilityLabel="Kategori" />
            </Field>
            <Field label="Haftalık hedef süre">
              <View style={styles.chips}>
                {PRESETS.map((p) => (
                  <Chip key={p} label={p ? formatMinutes(p) : 'Hedef yok'} active={targetMin === p} onPress={() => setTarget(p)} />
                ))}
              </View>
              <View style={styles.row}>
                <Input value={hours} onChangeText={(v) => setHours(v.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" keyboardType="number-pad" accessibilityLabel="Hedef saat" style={styles.num} />
                <Text style={styles.unit}>saat</Text>
                <Input value={mins} onChangeText={(v) => setMins(v.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" keyboardType="number-pad" accessibilityLabel="Hedef dakika" style={styles.num} />
                <Text style={styles.unit}>dk</Text>
              </View>
              <Text style={styles.hint}>
                Hedef Pazar 23:59’a kadar dolmalı. Çalışmadığın gün zincir kırılmaz. Değişiklik bu haftadan itibaren geçerlidir.
              </Text>
            </Field>
            <Field label="Gelecek vizyonu">
              <Input
                value={vision}
                onChangeText={setVision}
                multiline
                maxLength={800}
                placeholder="Bu alanda nereye varmak istiyorsun?"
                accessibilityLabel="Gelecek vizyonu"
                style={styles.multi}
              />
            </Field>
            {interest ? (
              <Pressable
                onPress={() => {
                  haptic.tap();
                  if (!confirm) return setConfirm(true);
                  remove(interest.id);
                  onClose();
                }}
                accessibilityRole="button"
                style={styles.delete}>
                <Text style={styles.deleteText}>{confirm ? 'Emin misin? Tüm kayıtları gizlenir, tekrar dokun' : 'İlgi alanını sil'}</Text>
              </Pressable>
            ) : null}
          </ScrollView>
          {problem ? <Text style={styles.hint}>{problem}</Text> : null}
          <Pressable disabled={!!problem} onPress={save} accessibilityRole="button" style={[styles.save, !!problem && { opacity: 0.4 }]}>
            <Text style={styles.saveText}>{interest ? 'Kaydet' : 'Ekle'}</Text>
          </Pressable>
          <CancelButton onPress={onClose} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Input(props: TextInputProps) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  return <TextInput placeholderTextColor={t.textFaint} {...props} style={[styles.input, props.style]} />;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={{ gap: S.sm }}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: t.backdrop },
    sheet: {
      backgroundColor: t.bg,
      borderTopLeftRadius: t.r.xl,
      borderTopRightRadius: t.r.xl,
      borderWidth: t.edge(1),
      borderColor: t.border,
      paddingHorizontal: S.lg,
      paddingTop: S.sm,
      gap: S.md,
      maxHeight: '94%',
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
    },
    handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: t.round(3), backgroundColor: t.border },
    heading: { color: t.text, fontSize: 20, fontWeight: '800' },
    form: { gap: S.lg, paddingBottom: S.sm, paddingRight: S.sm },
    label: { color: t.textDim, fontSize: 13, fontWeight: '700' },
    hint: { color: t.textDim, fontSize: 13, lineHeight: 18 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
    row: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    unit: { color: t.textDim, fontSize: 15, fontWeight: '700' },
    num: { width: 76, textAlign: 'center' },
    multi: { minHeight: 90, textAlignVertical: 'top', lineHeight: 22 },
    input: {
      backgroundColor: t.surface,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      color: t.text,
      fontSize: 16,
      fontWeight: '600',
      paddingHorizontal: S.md,
      paddingVertical: 12,
      ...t.sunken(),
    },
    delete: { alignItems: 'center', paddingVertical: 13, borderRadius: t.r.md, borderWidth: t.edge(1), borderColor: t.border },
    deleteText: { color: t.danger, fontSize: 14, fontWeight: '700', textAlign: 'center' },
    save: { alignItems: 'center', paddingVertical: 16, borderRadius: t.r.md, backgroundColor: t.accent, ...t.raised(t.accentDeep) },
    saveText: { color: t.onAccent, fontSize: 16, fontWeight: '800' },
  });
