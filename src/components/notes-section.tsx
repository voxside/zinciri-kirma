// Not defteri: liste + düzenleme sayfası. Notlar hesapla birlikte tüm cihazlara gelir (src/lib/sync.ts).

import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { haptic } from '@/lib/haptics';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { Note } from '@/types/models';
import { PinIcon, PlusIcon } from './icons';
import { Chip } from './pickers';
import { CancelButton, SheetHeader, sheetTop } from './sheet-ui';

const byRecent = (a: Note, b: Note) =>
  Number(b.pinned) - Number(a.pinned) || Date.parse(b.updatedAt) - Date.parse(a.updatedAt);

export function NotesSection() {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const all = useAppStore((s) => s.notes);
  const [target, setTarget] = useState<{ note?: Note } | null>(null);
  const notes = all.filter((n) => !n.deletedAt).sort(byRecent);

  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text style={styles.heading}>Not defteri</Text>
        <Pressable onPress={() => setTarget({})} accessibilityRole="button" accessibilityLabel="Yeni not" style={styles.add}>
          <PlusIcon size={20} color={t.onAccent} />
        </Pressable>
      </View>
      {notes.length === 0 ? (
        <Text style={styles.empty}>Henüz not yok. Yazdıkların hesabınla diğer cihazlarına da gelir.</Text>
      ) : (
        notes.map((n) => (
          <Pressable key={n.id} onPress={() => setTarget({ note: n })} accessibilityRole="button" style={styles.card}>
            <View style={styles.cardHead}>
              {n.pinned ? <PinIcon size={14} color={t.accent} /> : null}
              <Text style={styles.title} numberOfLines={1}>
                {n.title}
              </Text>
            </View>
            {n.content ? (
              <Text style={styles.preview} numberOfLines={3}>
                {n.content}
              </Text>
            ) : null}
          </Pressable>
        ))
      )}
      {target ? <NoteSheet key={target.note?.id ?? 'new'} note={target.note} onClose={() => setTarget(null)} /> : null}
    </View>
  );
}

function NoteSheet({ note, onClose }: { note?: Note; onClose: () => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const saveNote = useAppStore((s) => s.saveNote);
  const deleteNote = useAppStore((s) => s.deleteNote);
  const [title, setTitle] = useState(note?.title ?? '');
  const [content, setContent] = useState(note?.content ?? '');
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const [confirm, setConfirm] = useState(false);

  const [leaving, setLeaving] = useState(false);
  const dirty =
    title.trim() !== (note?.title ?? '') ||
    content.trim() !== (note?.content ?? '') ||
    pinned !== (note?.pinned ?? false);
  const save = () => {
    if (dirty && (title.trim() || content.trim())) saveNote({ id: note?.id, title, content, pinned });
    onClose();
  };
  // X, Vazgeç, arka plan ve ESC kaydetmeden çıkar; yazılmış not yanlış dokunuşla kaybolmasın diye önce sorulur.
  const cancel = () => {
    if (dirty && (title.trim() || content.trim()) && !leaving) return setLeaving(true);
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={cancel} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={cancel} accessibilityLabel="Kapat" />
        <View style={[styles.sheet, sheetTop(insets.top), { paddingBottom: insets.bottom + S.lg }]}>
          <SheetHeader title={note ? 'Notu düzenle' : 'Yeni not'} onClose={cancel} />
          <TextInput
            value={title}
            onChangeText={setTitle}
            autoFocus={!note}
            maxLength={120}
            placeholder="Başlık"
            placeholderTextColor={t.textFaint}
            accessibilityLabel="Not başlığı"
            style={styles.titleInput}
          />
          <TextInput
            value={content}
            onChangeText={setContent}
            multiline
            placeholder="Notunu yaz…"
            placeholderTextColor={t.textFaint}
            accessibilityLabel="Not metni"
            style={styles.body}
          />
          <View style={styles.actions}>
            <Chip label={pinned ? 'Sabitlendi' : 'Sabitle'} active={pinned} onPress={() => setPinned((v) => !v)} />
            {note ? (
              <Pressable
                onPress={() => {
                  haptic.tap();
                  if (!confirm) return setConfirm(true);
                  deleteNote(note.id);
                  onClose();
                }}
                accessibilityRole="button"
                style={styles.delete}>
                <Text style={styles.deleteText}>{confirm ? 'Emin misin? Tekrar dokun' : 'Notu sil'}</Text>
              </Pressable>
            ) : null}
          </View>
          {leaving ? <Text style={styles.deleteText}>Not kaydedilmedi. Kaydetmeden çıkmak için tekrar dokun.</Text> : null}
          <Pressable onPress={save} accessibilityRole="button" style={styles.save}>
            <Text style={styles.saveText}>Kaydet</Text>
          </Pressable>
          <CancelButton label={leaving ? 'Kaydetmeden çık' : 'Vazgeç'} onPress={cancel} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    section: { gap: S.sm },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    heading: { color: t.text, fontSize: 18, fontWeight: '800' },
    add: { width: 44, height: 44, borderRadius: t.round(22), backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', ...t.raised(t.accentDeep) },
    empty: { color: t.textDim, fontSize: 14, lineHeight: 20 },
    card: { padding: S.lg, borderRadius: t.r.lg, backgroundColor: t.surface, borderWidth: t.edge(1), borderColor: t.border, gap: 4, ...t.panel() },
    cardHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    title: { color: t.text, fontSize: 16, fontWeight: '700', flexShrink: 1 },
    preview: { color: t.textDim, fontSize: 14, lineHeight: 20 },
    flex: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: t.backdrop },
    sheet: {
      backgroundColor: t.bg,
      borderTopLeftRadius: t.r.xl,
      borderTopRightRadius: t.r.xl,
      borderWidth: t.edge(1),
      borderColor: t.border,
      padding: S.lg,
      gap: S.md,
      maxHeight: '94%',
      width: '100%',
      maxWidth: MaxContentWidth,
      alignSelf: 'center',
    },
    titleInput: { color: t.text, fontSize: 20, fontWeight: '800', paddingVertical: 8 },
    body: {
      color: t.text,
      fontSize: 16,
      lineHeight: 23,
      minHeight: 220,
      textAlignVertical: 'top',
      backgroundColor: t.surface,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      padding: S.md,
      ...t.panel(),
    },
    actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.md },
    delete: { minHeight: 44, justifyContent: 'center', paddingHorizontal: S.md },
    deleteText: { color: t.danger, fontSize: 14, fontWeight: '700' },
    save: { alignItems: 'center', paddingVertical: 16, borderRadius: t.r.md, backgroundColor: t.accent, ...t.raised(t.accentDeep) },
    saveText: { color: t.onAccent, fontSize: 16, fontWeight: '800' },
  });
