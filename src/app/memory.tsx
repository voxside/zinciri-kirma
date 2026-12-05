// Notlar sekmesi. Adresi eski bağlantılar ve kestirmeler bozulmasın diye /memory olarak kaldı.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NoteSheet, NotesSection } from '@/components/notes-section';
import { Fab } from '@/components/ui';
import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { useStyles } from '@/theme/theme-context';
import type { Note } from '@/types/models';

export default function NotesScreen() {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [target, setTarget] = useState<{ note?: Note } | null>(null);
  return (
    <View style={styles.screen}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingTop: insets.top + S.md }]}>
        <Text style={styles.heading}>Notlar</Text>
        <NotesSection onOpen={(note) => setTarget({ note })} />
      </ScrollView>
      <Fab label="Yeni not" onPress={() => setTarget({})} />
      {target ? <NoteSheet key={target.note?.id ?? 'new'} note={target.note} onClose={() => setTarget(null)} /> : null}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.screen },
    content: { paddingHorizontal: S.lg, paddingBottom: 120, gap: S.lg, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
    heading: { color: t.text, ...t.type.display },
  });
