// Kestirmeler: kişiye özel anahtar üret / iptal et, iPhone Kestirmeleri ve Claude bağlayıcısı kurulumu.
// Ayarlar'dan açılır (alt menüde sekmesi yok). Anahtar yalnızca üretildiği an bu ekranda görünür; saklanmaz.

import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChevronIcon } from '@/components/icons';
import { BackLink } from '@/components/ui';
import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { openAccount } from '@/lib/account-gate';
import { dayKey, formatLongDate } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { copyText, createKey, type KeyRow, LABEL_MAX, listKeys, revokeKey, shortcutLink } from '@/lib/keys';
import { useSyncStatus } from '@/lib/sync';
import { useStyles, useTheme } from '@/theme/theme-context';

// Uygulama sahibinin iPhone'unda bir kez hazırlayıp paylaştığı iCloud kestirmeleri (README → Kestirmeler).
const MORNING_LINK = shortcutLink(process.env.EXPO_PUBLIC_SHORTCUT_MORNING_URL);
const TASK_LINK = shortcutLink(process.env.EXPO_PUBLIC_SHORTCUT_TASK_URL);

const origin = () => (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : (process.env.EXPO_PUBLIC_API_URL ?? ''));

export default function ShortcutsScreen() {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const status = useSyncStatus((s) => s.status);
  const signedIn = status !== 'off' && status !== 'signed_out';
  const [keys, setKeys] = useState<KeyRow[] | null>(null);
  const [error, setError] = useState('');
  // Yeni anahtar yalnızca bu ekranın belleğinde; sayfadan çıkınca bir daha gösterilemez.
  const [fresh, setFresh] = useState<string | null>(null);

  const reload = useCallback(() => {
    listKeys().then(
      (k) => {
        setKeys(k);
        setError('');
      },
      (e: Error) => setError(e.message),
    );
  }, []);
  useEffect(() => {
    if (signedIn) reload();
  }, [signedIn, reload]);

  const base = origin();
  const key = fresh ?? 'ANAHTARIN';

  return (
    <ScrollView
      style={styles.screen}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + S.md }]}>
      <BackLink label="Ayarlar" onPress={() => router.navigate('/settings')} />
      <Text style={styles.heading}>Kestirmeler</Text>
      <Text style={styles.lead}>Siri ile sabah planını dinle, sesle görev ekle ya da Claude’a bağla. Her cihaz için ayrı anahtar üret; kaybolursa iptal et.</Text>

      {!signedIn ? (
        <View style={styles.card}>
          <Text style={styles.title}>Önce giriş yap</Text>
          <Text style={styles.text}>Kestirmeler hesabındaki verilerle çalışır.</Text>
          <Pressable onPress={() => openAccount('signin')} accessibilityRole="button">
            <Text style={[styles.text, { color: t.primary, fontWeight: '700' }]}>Giriş yap ya da hesap aç</Text>
          </Pressable>
        </View>
      ) : (
        <>
          {fresh ? <FreshKey value={fresh} onDone={() => setFresh(null)} /> : <NewKey onCreated={(k) => (setFresh(k), reload())} />}
          <KeyList keys={keys} error={error} onChanged={reload} />
        </>
      )}

      <Guide title="Sabah özeti" hint="Alarm kapanınca Siri günün planını okur" link={MORNING_LINK}>
        <Step n={1}>Kestirmeler uygulamasında yeni kestirme aç, adını “Günaydın” koy.</Step>
        <Step n={2}>
          “URL İçeriğini Al” (Get Contents of URL) eylemini ekle. Başlıklar’a <Text style={styles.code}>x-api-key</Text> ekle, değerine anahtarını
          yapıştır. Adres:
        </Step>
        <Copy value={`${base}/api/morning?format=text`} />
        <Step n={3}>“Metni Seslendir” (Speak Text) eylemini ekle.</Step>
        <Step n={4}>Otomasyon → Alarm → “Durdurulduğunda” → bu kestirmeyi çalıştır. “Çalıştırmadan önce sor”u kapat.</Step>
        <Text style={styles.sub}>İnternet yokken de okusun (isteğe bağlı)</Text>
        <Step n={5}>2. adımdan sonra “Dosyayı Kaydet” ile metni zinciri-sabah.txt adıyla kaydet, “Üzerine Yaz”ı aç.</Step>
        <Step n={6}>
          En başa “Ağ Ayrıntılarını Al” ve “Eğer” ekle: Wi-Fi adı da şebeke de yoksa “Dosyayı Al” ile zinciri-sabah.txt’yi aç ve seslendir. Böylece
          bağlantı yokken son kaydedilen plan okunur.
        </Step>
      </Guide>

      <Guide title="Sesle görev ekle" hint="“Hey Siri, görev ekle” de, cümleni söyle" link={TASK_LINK}>
        <Step n={1}>Yeni kestirme aç, adını “Görev ekle” koy.</Step>
        <Step n={2}>“Metni Dikte Et” (Dictate Text) eylemini ekle.</Step>
        <Step n={3}>
          “URL İçeriğini Al” ekle: Yöntem POST, Başlıklar’a <Text style={styles.code}>x-api-key</Text> = anahtarın, İstek Gövdesi JSON:{' '}
          <Text style={styles.code}>text</Text> = Dikte Edilen Metin. Adres:
        </Step>
        <Copy value={`${base}/api/siri-task`} />
        <Step n={4}>“Sözlük Değerini Al” ile <Text style={styles.code}>reply</Text> değerini al, “Metni Seslendir” ile oku.</Step>
        <Text style={styles.note}>Sesle eklemenin günlük hakkı sınırlıdır; uygulamadan eklemek her zaman serbest.</Text>
      </Guide>

      <Guide title="Claude bağlayıcısı" hint="Claude sabah brifingini yazar, takvimini aktarır">
        <Step n={1}>claude.ai → Ayarlar → Bağlayıcılar → “Özel bağlayıcı ekle”.</Step>
        <Step n={2}>{fresh ? 'Adresi yapıştır (yeni anahtarın içinde):' : 'Adresi yapıştır; ANAHTARIN yerine anahtarını yaz (yeni anahtar üretince adres hazır gelir):'}</Step>
        <Copy value={`${base}/api/mcp?key=${key}`} />
        <Text style={styles.note}>Bu adres anahtarını içerir; kimseyle paylaşma.</Text>
      </Guide>
    </ScrollView>
  );
}

function NewKey({ onCreated }: { onCreated: (key: string) => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const [label, setLabel] = useState('iPhone');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const create = () => {
    haptic.tap();
    setBusy(true);
    setError('');
    createKey(label).then(
      (k) => {
        setBusy(false);
        onCreated(k);
      },
      (e: Error) => {
        setBusy(false);
        setError(e.message);
      },
    );
  };
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Yeni anahtar</Text>
      <View style={styles.row}>
        <TextInput
          value={label}
          onChangeText={setLabel}
          maxLength={LABEL_MAX}
          placeholder="Cihaz adı"
          placeholderTextColor={t.textFaint}
          accessibilityLabel="Anahtarın adı"
          style={[styles.input, { flex: 1, minWidth: 0 }]}
        />
        <Pressable onPress={create} disabled={busy} accessibilityRole="button" style={({ pressed }) => [styles.primary, (pressed || busy) && { opacity: 0.7 }]}>
          {busy ? <ActivityIndicator color={t.onAccent} /> : <Text style={styles.primaryText}>Anahtar üret</Text>}
        </Pressable>
      </View>
      {error ? (
        <Text role="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function FreshKey({ value, onDone }: { value: string; onDone: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.card, styles.fresh]} accessibilityLiveRegion="polite">
      <Text style={styles.title}>Anahtarın hazır</Text>
      <Text style={styles.text}>Yalnızca şimdi görünür. Kopyalayıp kestirmeye yapıştır; kaybedersen iptal edip yenisini üret.</Text>
      <Copy value={value} label="Anahtarı kopyala" />
      <Pressable onPress={onDone} accessibilityRole="button" style={styles.ghost}>
        <Text style={styles.ghostText}>Tamam, kaydettim</Text>
      </Pressable>
    </View>
  );
}

function KeyList({ keys, error, onChanged }: { keys: KeyRow[] | null; error: string; onChanged: () => void }) {
  const t = useTheme();
  const styles = useStyles(makeStyles);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [fail, setFail] = useState('');
  if (error) return <Text style={styles.error}>{error}</Text>;
  if (!keys) return <ActivityIndicator color={t.primary} />;
  if (!keys.length) return <Text style={styles.text}>Henüz anahtarın yok.</Text>;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Anahtarların</Text>
      {keys.map((k) => (
        <View key={k.id} style={styles.keyRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.keyName}>{k.label || 'Kestirme'}</Text>
            <Text style={styles.text}>
              {k.prefix}… · {k.lastUsedAt ? `son kullanım ${formatLongDate(dayKey(new Date(k.lastUsedAt)))}` : 'henüz kullanılmadı'}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              haptic.tap();
              if (confirm !== k.id) return setConfirm(k.id);
              revokeKey(k.id).then(
                () => {
                  setConfirm(null);
                  setFail('');
                  onChanged();
                },
                (e: Error) => setFail(e.message),
              );
            }}
            accessibilityRole="button"
            accessibilityLabel={confirm === k.id ? `${k.label} anahtarını iptal etmeyi onayla` : `${k.label} anahtarını iptal et`}
            style={[styles.revoke, confirm === k.id && { backgroundColor: t.danger }]}>
            <Text style={[styles.revokeText, confirm === k.id && { color: '#fff' }]}>{confirm === k.id ? 'Emin misin?' : 'İptal et'}</Text>
          </Pressable>
        </View>
      ))}
      {fail ? <Text style={styles.error}>{fail}</Text> : null}
    </View>
  );
}

function Guide({ title, hint, link, children }: { title: string; hint: string; link?: string | null; children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.card}>
      <Pressable
        onPress={() => {
          haptic.tap();
          setOpen((v) => !v);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={styles.guideHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.text}>{hint}</Text>
        </View>
        <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          <ChevronIcon />
        </View>
      </Pressable>
      {open ? (
        <View style={{ gap: S.sm }}>
          {link ? (
            <>
              <Pressable onPress={() => void Linking.openURL(link)} accessibilityRole="link" style={styles.primary}>
                <Text style={styles.primaryText}>Hazır kestirmeyi ekle</Text>
              </Pressable>
              <Text style={styles.note}>Eklerken anahtarın sorulur; yukarıda ürettiğin anahtarı yapıştır. Ya da kendin kur:</Text>
            </>
          ) : null}
          {children}
        </View>
      ) : null}
    </View>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.step}>
      <Text style={styles.stepNo}>{n}</Text>
      <Text style={[styles.stepText, { flex: 1 }]}>{children}</Text>
    </View>
  );
}

function Copy({ value, label = 'Kopyala' }: { value: string; label?: string }) {
  const styles = useStyles(makeStyles);
  const [done, setDone] = useState<boolean | null>(null);
  return (
    <View style={styles.copy}>
      <Text selectable style={styles.copyValue} numberOfLines={3}>
        {value}
      </Text>
      <Pressable
        onPress={() => {
          haptic.tap();
          void copyText(value).then(setDone);
        }}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={styles.copyBtn}>
        <Text style={styles.copyBtnText}>{done === null ? label : done ? 'Kopyalandı' : 'Elle seç'}</Text>
      </Pressable>
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.screen },
    content: { paddingHorizontal: S.lg, paddingBottom: S.xxl, gap: S.lg, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
    heading: { color: t.text, ...t.type.display },
    lead: { color: t.textDim, fontSize: 15, lineHeight: 22 },
    card: { padding: S.lg, gap: S.sm, borderRadius: t.r.lg, backgroundColor: t.surface, borderWidth: t.edge(1), borderColor: t.border, ...t.panel() },
    fresh: { borderColor: t.primary, borderWidth: t.edge(2) },
    title: { color: t.text, fontSize: 16, fontWeight: '800' },
    sub: { color: t.text, fontSize: 14, fontWeight: '800', marginTop: S.sm },
    text: { color: t.textDim, fontSize: 13, lineHeight: 18 },
    note: { color: t.textDim, fontSize: 13, lineHeight: 18, fontStyle: 'italic' },
    error: { color: t.danger, fontSize: 14, lineHeight: 20, fontWeight: '600' },
    row: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    input: {
      minHeight: 46,
      backgroundColor: t.well,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      color: t.text,
      fontSize: 16,
      paddingHorizontal: S.md,
    },
    primary: { minHeight: 46, paddingHorizontal: S.lg, borderRadius: t.r.md, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', ...t.raised(t.accentDeep) },
    primaryText: { color: t.onAccent, fontSize: 15, fontWeight: '800' },
    ghost: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    ghostText: { color: t.primary, fontSize: 15, fontWeight: '800' },
    keyRow: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.sm, borderTopWidth: t.edge(1), borderTopColor: t.border },
    keyName: { color: t.text, fontSize: 15, fontWeight: '700' },
    revoke: { minHeight: 38, paddingHorizontal: S.md, borderRadius: t.r.pill, borderWidth: t.edge(1), borderColor: t.danger, alignItems: 'center', justifyContent: 'center' },
    revokeText: { color: t.danger, fontSize: 13, fontWeight: '800' },
    guideHead: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 44 },
    step: { flexDirection: 'row', gap: S.sm, alignItems: 'flex-start' },
    stepNo: { color: t.primary, fontSize: 14, fontWeight: '900', minWidth: 16, lineHeight: 20 },
    stepText: { color: t.text, fontSize: 14, lineHeight: 20 },
    code: { fontFamily: Platform.select({ web: 'ui-monospace, Menlo, Consolas, monospace', default: undefined }), fontWeight: '700' },
    copy: { gap: S.sm, padding: S.sm, borderRadius: t.r.md, backgroundColor: t.well, borderWidth: t.edge(1), borderColor: t.border },
    copyValue: { minWidth: 0, color: t.text, fontSize: 13, fontFamily: Platform.select({ web: 'ui-monospace, Menlo, Consolas, monospace', default: undefined }) },
    copyBtn: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: S.lg, borderRadius: t.r.pill, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' },
    copyBtnText: { color: t.text, fontSize: 13, fontWeight: '800' },
  });
