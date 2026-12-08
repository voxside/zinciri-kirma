// Not defteri: liste + düzenleme sayfası. Notlar hesapla birlikte tüm cihazlara gelir (src/lib/sync.ts).

import { useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { resetPageScroll } from '@/hooks/use-web-pwa';
import { haptic } from '@/lib/haptics';
import { pickCompressedImage } from '@/lib/image-pick';
import { canAddImage, imagesSize, MAX_NOTE_IMAGES } from '@/shared/note-images';
import { useAppStore } from '@/store/app-store';
import { useStyles, useTheme } from '@/theme/theme-context';
import type { Note } from '@/types/models';
import { CloseIcon, PinIcon } from './icons';
import { Chip } from './pickers';
import { CancelButton, SheetHeader, sheetTop } from './sheet-ui';
import { showToast } from './toast';

const byRecent = (a: Note, b: Note) =>
  Number(b.pinned) - Number(a.pinned) || Date.parse(b.updatedAt) - Date.parse(a.updatedAt);

/** Not listesi; dokununca onOpen(not). Yeni not ekranın sağ alt düğmesinden açılır (src/app/memory.tsx). */
export function NotesSection({ onOpen }: { onOpen: (note: Note) => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const all = useAppStore((s) => s.notes);
  const notes = all.filter((n) => !n.deletedAt).sort(byRecent);

  return (
    <View style={styles.section}>
      {notes.length === 0 ? (
        <Text style={styles.empty}>Henüz not yok. Aklına geleni sağ alttaki + ile yaz.</Text>
      ) : (
        notes.map((n) => (
          <Pressable key={n.id} onPress={() => onOpen(n)} accessibilityRole="button" style={styles.card}>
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
            {n.images?.length ? (
              <View style={styles.thumbRow}>
                {n.images.map((src, i) => (
                  <Image key={i} source={{ uri: src }} style={styles.cardThumb} accessibilityLabel={`Resim ${i + 1}`} />
                ))}
              </View>
            ) : null}
          </Pressable>
        ))
      )}
    </View>
  );
}

export function NoteSheet({ note, onClose: close }: { note?: Note; onClose: () => void }) {
  // Kapanırken klavyeyi indir ve sayfayı başa al (iOS'ta görünüm kayık kalmasın)
  const onClose = () => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') (document.activeElement as HTMLElement | null)?.blur?.();
    close();
    setTimeout(resetPageScroll, 60);
  };
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const saveNote = useAppStore((s) => s.saveNote);
  const deleteNote = useAppStore((s) => s.deleteNote);
  const [title, setTitle] = useState(note?.title ?? '');
  const [content, setContent] = useState(note?.content ?? '');
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const [images, setImages] = useState<string[]>(note?.images ?? []);
  const [viewing, setViewing] = useState<string | null>(null);
  const allNotes = useAppStore((s) => s.notes);
  const addImage = async () => {
    haptic.tap();
    const src = await pickCompressedImage();
    if (!src) return;
    const others = imagesSize(allNotes.filter((n) => n.id !== note?.id));
    const ok = canAddImage(images, others, src);
    if (ok === 'full') return showToast(`Bir notta en çok ${MAX_NOTE_IMAGES} resim olabilir`);
    if (ok === 'space') return showToast('Resimler için yer doldu. Eski bir resmi sil.');
    setImages((v) => [...v, src]);
  };
  const [confirm, setConfirm] = useState(false);

  const [leaving, setLeaving] = useState(false);
  const dirty =
    title.trim() !== (note?.title ?? '') ||
    content.trim() !== (note?.content ?? '') ||
    pinned !== (note?.pinned ?? false) ||
    images.join('|') !== (note?.images ?? []).join('|');
  const save = () => {
    if (dirty && (title.trim() || content.trim() || images.length)) saveNote({ id: note?.id, title, content, pinned, images });
    onClose();
  };
  // X, Vazgeç, arka plan ve ESC kaydetmeden çıkar; yazılmış not yanlış dokunuşla kaybolmasın diye önce sorulur.
  const cancel = () => {
    if (dirty && (title.trim() || content.trim() || images.length) && !leaving) return setLeaving(true);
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
          {images.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbRow}>
              {images.map((src, i) => (
                <View key={i} style={styles.thumbBox}>
                  <Pressable onPress={() => setViewing(src)} accessibilityRole="imagebutton" accessibilityLabel={`Resim ${i + 1}, büyüt`}>
                    <Image source={{ uri: src }} style={styles.thumb} />
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      haptic.tap();
                      setImages((v) => v.filter((_, k) => k !== i));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Resim ${i + 1} sil`}
                    style={styles.thumbDel}>
                    <CloseIcon size={12} color="#fff" />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          ) : null}
          <View style={styles.actions}>
            <View style={styles.chips}>
              <Chip label={pinned ? 'Sabitlendi' : 'Sabitle'} active={pinned} onPress={() => setPinned((v) => !v)} />
              {Platform.OS === 'web' && images.length < MAX_NOTE_IMAGES ? <Chip label="+ Resim" active={false} onPress={() => void addImage()} /> : null}
            </View>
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
      {viewing ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setViewing(null)} statusBarTranslucent>
          <Pressable style={styles.viewer} onPress={() => setViewing(null)} accessibilityRole="button" accessibilityLabel="Resmi kapat">
            <Image source={{ uri: viewing }} style={styles.viewerImg} resizeMode="contain" />
          </Pressable>
        </Modal>
      ) : null}
    </Modal>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    section: { gap: S.sm },
    empty: { color: t.textDim, fontSize: 14, lineHeight: 20 },
    card: { padding: S.lg, borderRadius: t.r.lg, backgroundColor: t.surface, borderWidth: t.edge(1), borderColor: t.border, gap: 4, ...t.panel() },
    cardHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    title: { color: t.text, fontSize: 16, fontWeight: '700', flexShrink: 1 },
    preview: { color: t.textDim, fontSize: 14, lineHeight: 20 },
    flex: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: t.backdrop },
    sheet: {
      backgroundColor: t.sheetBg,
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
      ...t.sheet(),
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
    chips: { flexDirection: 'row', gap: S.sm, flexWrap: 'wrap', flexShrink: 1 },
    thumbRow: { flexDirection: 'row', gap: S.sm },
    cardThumb: { width: 54, height: 54, borderRadius: t.r.sm, backgroundColor: t.surface2 },
    thumbBox: { position: 'relative' },
    thumb: { width: 84, height: 84, borderRadius: t.r.md, backgroundColor: t.surface2 },
    thumbDel: { position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: t.round(12), backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
    viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center', padding: S.md },
    viewerImg: { width: '100%', height: '100%' },
    actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.md },
    delete: { minHeight: 44, justifyContent: 'center', paddingHorizontal: S.md },
    deleteText: { color: t.danger, fontSize: 14, fontWeight: '700' },
    save: { alignItems: 'center', paddingVertical: 16, borderRadius: t.r.md, backgroundColor: t.accent, ...t.raised(t.accentDeep) },
    saveText: { color: t.onAccent, fontSize: 16, fontWeight: '800' },
  });
