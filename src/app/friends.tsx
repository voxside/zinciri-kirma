// Arkadaşlar: davet kodu, kodla ekleme, istekler, arkadaş listesi (dürtme) ve haftalık sıralama.
// Ana ekrandaki 👥 düğmesinden açılır (alt menüde sekmesi yok). Arkadaşlar birbirinin görevlerini göremez; yalnızca
// ad, karakter, zincir günü ve bugünkü yüzde görünür.

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WaterSprite } from '@/glass/sea-art';
import { BackLink, Segmented } from '@/components/ui';
import { MaxContentWidth, S, type Theme } from '@/constants/theme';
import { openAccount, useAccountGate } from '@/lib/account-gate';
import { haptic } from '@/lib/haptics';
import { copyText } from '@/lib/keys';
import { disablePush, enablePush, usePushState } from '@/lib/push-notifications';
import { isSupabaseConfigured } from '@/lib/supabase';
import { MAIN_CATS } from '@/shared/figures';
import { NUDGE_KEYS, NUDGE_TEXT, type NudgeKey, rateForToday } from '@/shared/friends';
import { useAppStore } from '@/store/app-store';
import { type Friend, type FriendRequest, useFriendsStore } from '@/store/friends-store';
import { useStyles, useTheme } from '@/theme/theme-context';

type Tab = 'friends' | 'board';

export default function FriendsScreen() {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const member = useAccountGate((s) => s.session === 'member') || !isSupabaseConfigured;
  const today = useAppStore((s) => s.today);
  const incoming = useFriendsStore((s) => s.incomingRequests.length);
  const [tab, setTab] = useState<Tab>('friends');

  // Ekran her açıldığında bir kez okunur (canlı abonelik yok).
  useFocusEffect(
    useCallback(() => {
      if (member) void useFriendsStore.getState().fetchFriendsData(today);
    }, [member, today]),
  );

  return (
    <ScrollView
      style={styles.screen}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + S.md, paddingBottom: insets.bottom + S.xxl * 2 }]}>
      <BackLink label="Bugün" onPress={() => router.navigate('/')} />
      <Text style={styles.heading}>Arkadaşlar</Text>
      {!member ? (
        <View style={styles.card}>
          <Text style={styles.title}>Önce giriş yap</Text>
          <Text style={styles.text}>Arkadaş eklemek için hesabın olmalı.</Text>
          <Pressable onPress={() => openAccount('signin')} accessibilityRole="button" style={styles.ghost}>
            <Text style={styles.ghostText}>Giriş yap ya da hesap aç</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <Segmented<Tab>
            options={[
              { value: 'friends', label: incoming ? `Arkadaşlar (${incoming})` : 'Arkadaşlar' },
              { value: 'board', label: 'Sıralama' },
            ]}
            value={tab}
            onChange={setTab}
          />
          <LoadState />
          {tab === 'friends' ? <FriendsTab today={today} /> : <BoardTab />}
        </>
      )}
    </ScrollView>
  );
}

function LoadState() {
  const styles = useStyles(makeStyles);
  const t = useTheme();
  const { isLoading, error } = useFriendsStore();
  const today = useAppStore((s) => s.today);
  if (error)
    return (
      <View style={[styles.card, styles.row]} accessibilityRole="alert">
        <Text style={[styles.error, { flex: 1 }]}>{error}</Text>
        <Pressable onPress={() => void useFriendsStore.getState().fetchFriendsData(today)} accessibilityRole="button" style={styles.smallBtn}>
          <Text style={styles.smallBtnText}>Tekrar dene</Text>
        </Pressable>
      </View>
    );
  return isLoading ? <ActivityIndicator color={t.primary} accessibilityLabel="Yükleniyor" /> : null;
}

// ── Arkadaşlar sekmesi ───────────────────────────────────────────────────────
function FriendsTab({ today }: { today: string }) {
  const styles = useStyles(makeStyles);
  const { friends, incomingRequests, outgoingRequests } = useFriendsStore();
  return (
    <>
      <MyCodeCard />
      <AddByCode />
      <PushCard />

      <Section title="Gelen İstekler" count={incomingRequests.length}>
        {incomingRequests.length ? incomingRequests.map((r) => <IncomingRow key={r.friendshipId} req={r} />) : <Text style={styles.empty}>Bekleyen istek yok.</Text>}
      </Section>

      <Section title="Arkadaşlarım">
        {friends.length ? (
          friends.map((f) => <FriendRow key={f.friendshipId} friend={f} today={today} />)
        ) : (
          <Text style={styles.empty}>Henüz arkadaşın yok. Kodunu paylaş ya da bir arkadaşının kodunu yukarıya yaz.</Text>
        )}
      </Section>

      <Section title="Gönderilen İstekler">
        {outgoingRequests.length ? outgoingRequests.map((r) => <OutgoingRow key={r.friendshipId} req={r} />) : <Text style={styles.empty}>Gönderilmiş istek yok.</Text>}
      </Section>
    </>
  );
}

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={[styles.title, { flex: 1 }]} accessibilityRole="header">
          {title}
        </Text>
        {count ? (
          <View style={styles.badge} accessibilityLabel={`${count} yeni`}>
            <Text style={styles.badgeText}>{count}</Text>
          </View>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function MyCodeCard() {
  const styles = useStyles(makeStyles);
  const code = useFriendsStore((s) => s.myFriendCode);
  const [copied, setCopied] = useState(false);
  const canShare = Platform.OS === 'web' && typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const copy = async () => {
    if (!code) return;
    haptic.tap();
    if (await copyText(code)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };
  const share = async () => {
    if (!code) return;
    haptic.tap();
    const text = `Zinciri Kırma'da arkadaş olalım! Kodum: ${code}`;
    try {
      await navigator.share({ title: 'Zinciri Kırma', text, url: typeof window !== 'undefined' ? window.location.origin : undefined });
    } catch {
      /* vazgeçildi */
    }
  };
  return (
    <View style={styles.card}>
      <Text style={styles.label}>Arkadaş kodun</Text>
      <Text selectable style={styles.code} accessibilityLabel={code ? `Arkadaş kodun ${code.split('').join(' ')}` : 'Kod yükleniyor'}>
        {code ?? '—'}
      </Text>
      <View style={styles.row}>
        <Pressable onPress={copy} disabled={!code} accessibilityRole="button" style={({ pressed }) => [styles.secondary, { flex: 1 }, pressed && { opacity: 0.7 }]}>
          <Text style={styles.secondaryText}>{copied ? 'Kopyalandı!' : 'Kopyala'}</Text>
        </Pressable>
        {canShare ? (
          <Pressable onPress={share} disabled={!code} accessibilityRole="button" style={({ pressed }) => [styles.secondary, { flex: 1 }, pressed && { opacity: 0.7 }]}>
            <Text style={styles.secondaryText}>Paylaş</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function AddByCode() {
  const styles = useStyles(makeStyles);
  const t = useTheme();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const send = async () => {
    if (busy || !code) return;
    setBusy(true);
    setMsg(null);
    const r = await useFriendsStore.getState().sendFriendRequest(code);
    setBusy(false);
    if (r.ok) {
      haptic.complete();
      setCode('');
      setMsg({ ok: true, text: `${r.name} kişisine istek gönderildi.` });
    } else {
      setMsg({ ok: false, text: r.error });
    }
  };
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Kodla arkadaş ekle</Text>
      <View style={styles.addRow}>
        <TextInput
          value={code}
          onChangeText={(v) => {
            setCode(v.replace(/\s+/g, '').toUpperCase());
            setMsg(null);
          }}
          onSubmitEditing={send}
          placeholder="ZNC-XXXXX"
          placeholderTextColor={t.textFaint}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          maxLength={12}
          returnKeyType="send"
          accessibilityLabel="Arkadaş kodu"
          style={[styles.input, { flex: 1 }]}
        />
        <Pressable onPress={send} disabled={busy || !code} accessibilityRole="button" style={({ pressed }) => [styles.primary, (!code || busy) && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}>
          {busy ? <ActivityIndicator color={t.onAccent} /> : <Text style={styles.primaryText}>İstek Gönder</Text>}
        </Pressable>
      </View>
      {msg ? (
        <Text style={msg.ok ? styles.okText : styles.error} accessibilityLiveRegion="polite" accessibilityRole={msg.ok ? 'text' : 'alert'}>
          {msg.text}
        </Text>
      ) : null}
    </View>
  );
}

/** Bildirim izni: iPhone'da önce ana ekrana ekleme; destekleniyorsa aç/kapat. */
export function PushCard() {
  const styles = useStyles(makeStyles);
  const { state, refresh } = usePushState();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!state || state === 'unsupported' || state === 'no-key') return null;
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr('');
    const r = (await fn().catch(() => ({ ok: false, error: 'Bir sorun oldu. Tekrar dene.' }))) as { ok?: boolean; error?: string } | undefined;
    if (r && r.ok === false && r.error) setErr(r.error);
    setBusy(false);
    refresh();
  };
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Bildirimler</Text>
      {state === 'ios-install' ? (
        <Text style={styles.text}>iPhone&apos;da bildirim almak için Paylaş → Ana Ekrana Ekle adımıyla uygulamayı ana ekranına ekle.</Text>
      ) : state === 'denied' ? (
        <Text style={styles.text}>Bildirim izni kapalı. Tarayıcının site ayarlarından bu uygulamaya izin verebilirsin.</Text>
      ) : state === 'on' ? (
        <View style={styles.row}>
          <Text style={[styles.okText, { flex: 1 }]}>Bildirimler Açık ✓</Text>
          <Pressable onPress={() => run(disablePush)} disabled={busy} accessibilityRole="button" style={styles.smallBtn}>
            <Text style={styles.smallBtnText}>Kapat</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <Text style={styles.text}>Bir arkadaşın seni dürttüğünde ve akşam zincirin tehlikedeyken haber verelim.</Text>
          <Pressable onPress={() => run(enablePush)} disabled={busy} accessibilityRole="button" style={({ pressed }) => [styles.primary, pressed && { opacity: 0.8 }]}>
            <Text style={styles.primaryText}>Bildirimleri Aç 🔔</Text>
          </Pressable>
        </>
      )}
      {err ? (
        <Text style={styles.error} accessibilityRole="alert">
          {err}
        </Text>
      ) : null}
    </View>
  );
}

function Avatar({ id, size = 40 }: { id: string | null; size?: number }) {
  const styles = useStyles(makeStyles);
  const girl = MAIN_CATS.find((c) => c.id === id)?.sex === 'kiz';
  return (
    <View style={[styles.avatar, { width: size, height: size }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <WaterSprite mood="happy" size={size} girl={girl} />
    </View>
  );
}

function FriendRow({ friend, today }: { friend: Friend; today: string }) {
  const styles = useStyles(makeStyles);
  const t = useTheme();
  const nudged = useFriendsStore((s) => s.sentNudgeIdsToday.has(friend.id));
  const [picking, setPicking] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const rate = rateForToday(friend.dailyRate, friend.statsDay, today);

  const nudge = async (key: NudgeKey) => {
    setBusy(true);
    const ok = await useFriendsStore.getState().sendNudge(friend.id, key, today);
    setBusy(false);
    if (ok) {
      haptic.complete();
      setPicking(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    await useFriendsStore.getState().removeFriend(friend.friendshipId);
    setBusy(false);
  };

  return (
    <View style={styles.friend}>
      <View style={styles.row}>
        <Avatar id={friend.characterId} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text style={styles.name} numberOfLines={1}>
            {friend.name}
          </Text>
          <Text style={styles.meta}>🔥 {friend.streak} gün · Bugün %{rate}</Text>
          <View style={styles.bar} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: rate }} accessibilityLabel={`${friend.name} bugün yüzde ${rate}`}>
            <View style={[styles.barFill, { width: `${rate}%` }]} />
          </View>
        </View>
      </View>
      <View style={styles.actions}>
        <Pressable
          onPress={() => (haptic.tap(), setPicking((p) => !p), setConfirm(false))}
          disabled={nudged || busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: nudged, expanded: picking }}
          accessibilityLabel={nudged ? `${friend.name} bugün dürtüldü` : `${friend.name} kişisini dürt`}
          style={({ pressed }) => [styles.smallBtn, nudged && styles.doneBtn, pressed && { opacity: 0.7 }]}>
          <Text style={[styles.smallBtnText, nudged && { color: t.textDim }]}>{nudged ? 'Dürtüldü ✓' : 'Dürt 👋'}</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        {confirm ? (
          <>
            <Pressable onPress={() => setConfirm(false)} accessibilityRole="button" style={styles.smallBtn}>
              <Text style={styles.smallBtnText}>Vazgeç</Text>
            </Pressable>
            <Pressable onPress={remove} disabled={busy} accessibilityRole="button" accessibilityLabel={`${friend.name} arkadaşlıktan çıkarılsın`} style={styles.dangerBtn}>
              <Text style={styles.dangerText}>Evet, çıkar</Text>
            </Pressable>
          </>
        ) : (
          <Pressable onPress={() => (setConfirm(true), setPicking(false))} accessibilityRole="button" accessibilityLabel={`${friend.name} arkadaşlıktan çıkar`} style={styles.linkBtn}>
            <Text style={styles.linkDanger}>Çıkar</Text>
          </Pressable>
        )}
      </View>
      {picking && !nudged ? (
        <View style={styles.picks} accessibilityRole="menu">
          {NUDGE_KEYS.map((k) => (
            <Pressable key={k} onPress={() => nudge(k)} disabled={busy} accessibilityRole="menuitem" style={({ pressed }) => [styles.pick, pressed && { opacity: 0.7 }]}>
              <Text style={styles.pickText}>{NUDGE_TEXT[k]}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function IncomingRow({ req }: { req: FriendRequest }) {
  const styles = useStyles(makeStyles);
  const [busy, setBusy] = useState(false);
  const answer = async (accept: boolean) => {
    setBusy(true);
    const ok = await useFriendsStore.getState().respondToRequest(req.friendshipId, accept);
    if (ok && accept) haptic.complete();
    setBusy(false);
  };
  return (
    <View style={[styles.row, styles.reqRow]}>
      <Avatar id={req.characterId} size={34} />
      <Text style={[styles.name, { flex: 1, minWidth: 0 }]} numberOfLines={1}>
        {req.name}
      </Text>
      <Pressable onPress={() => answer(false)} disabled={busy} accessibilityRole="button" accessibilityLabel={`${req.name} isteğini reddet`} style={styles.smallBtn}>
        <Text style={styles.smallBtnText}>Reddet</Text>
      </Pressable>
      <Pressable onPress={() => answer(true)} disabled={busy} accessibilityRole="button" accessibilityLabel={`${req.name} isteğini kabul et`} style={styles.acceptBtn}>
        <Text style={styles.primaryText}>Kabul Et</Text>
      </Pressable>
    </View>
  );
}

function OutgoingRow({ req }: { req: FriendRequest }) {
  const styles = useStyles(makeStyles);
  const [busy, setBusy] = useState(false);
  return (
    <View style={[styles.row, styles.reqRow]}>
      <Avatar id={req.characterId} size={34} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.name} numberOfLines={1}>
          {req.name}
        </Text>
        <Text style={styles.meta}>Yanıt bekleniyor</Text>
      </View>
      <Pressable
        onPress={async () => {
          setBusy(true);
          await useFriendsStore.getState().removeFriend(req.friendshipId);
          setBusy(false);
        }}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={`${req.name} isteğini iptal et`}
        style={styles.smallBtn}>
        <Text style={styles.smallBtnText}>İptal Et</Text>
      </Pressable>
    </View>
  );
}

// ── Sıralama sekmesi ─────────────────────────────────────────────────────────
const MEDAL = ['🥇', '🥈', '🥉'];

function BoardTab() {
  const styles = useStyles(makeStyles);
  const rows = useFriendsStore((s) => s.weeklyLeaderboard);
  return (
    <View style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        Bu Hafta (Pzt–Paz)
      </Text>
      <Text style={styles.text}>Önce aktif gün, sonra ortalama tamamlama, sonra zincir.</Text>
      {rows.length < 2 ? (
        <Text style={styles.empty}>Sıralama için en az bir arkadaşın olmalı. Arkadaşlar sekmesinden kodunu paylaş.</Text>
      ) : (
        rows.map((r) => (
          <View
            key={r.id}
            style={[styles.boardRow, r.isMe && styles.boardMe]}
            accessible
            accessibilityLabel={`${r.rank}. ${r.isMe ? 'Sen' : r.name}: 7 günde ${r.weeklyActiveDays} gün, ortalama yüzde ${r.weeklyAvgCompletion}, ${r.streak} günlük zincir`}>
            <Text style={styles.rank}>{MEDAL[r.rank - 1] ?? r.rank}</Text>
            <Avatar id={r.characterId} size={30} />
            <Text style={[styles.name, { flex: 1, minWidth: 0 }]} numberOfLines={1}>
              {r.isMe ? `${r.name} (Sen)` : r.name}
            </Text>
            <Text style={styles.stat}>{r.weeklyActiveDays}/7 gün</Text>
            <Text style={styles.stat}>%{r.weeklyAvgCompletion}</Text>
            <Text style={styles.stat}>🔥 {r.streak}</Text>
          </View>
        ))
      )}
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.screen },
    content: { paddingHorizontal: S.lg, gap: S.lg, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
    heading: { color: t.text, ...t.type.display },
    card: { padding: S.lg, gap: S.md, borderRadius: t.r.lg, backgroundColor: t.surface, borderWidth: t.edge(1), borderColor: t.border, ...t.panel() },
    row: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
    title: { color: t.text, fontSize: 16, fontWeight: '800' },
    label: { color: t.textDim, fontSize: 13, fontWeight: '700' },
    text: { color: t.textDim, fontSize: 14, lineHeight: 20 },
    empty: { color: t.textDim, fontSize: 14, lineHeight: 20, fontStyle: 'italic' },
    error: { color: t.danger, fontSize: 14, lineHeight: 20, fontWeight: '600' },
    okText: { color: t.primary, fontSize: 14, lineHeight: 20, fontWeight: '700' },
    code: { color: t.text, fontSize: 30, lineHeight: 38, fontWeight: '900', letterSpacing: 2 },
    addRow: { flexDirection: 'row', alignItems: 'stretch', gap: S.sm, flexWrap: 'wrap' },
    input: {
      minHeight: 48,
      minWidth: 150,
      backgroundColor: t.well,
      borderRadius: t.r.md,
      borderWidth: t.edge(1),
      borderColor: t.border,
      color: t.text,
      // iOS Safari 16 pikselin altında odaklanınca sayfayı büyütür.
      fontSize: 17,
      letterSpacing: 1,
      paddingHorizontal: S.md,
    },
    primary: { minHeight: 48, paddingHorizontal: S.lg, borderRadius: t.r.md, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', ...t.raised(t.accentDeep) },
    primaryText: { color: t.onAccent, fontSize: 15, fontWeight: '800' },
    secondary: { minHeight: 44, paddingHorizontal: S.md, borderRadius: t.r.pill, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' },
    secondaryText: { color: t.text, fontSize: 14, fontWeight: '800' },
    ghost: { minHeight: 44, justifyContent: 'center' },
    ghostText: { color: t.primary, fontSize: 15, fontWeight: '800' },
    badge: { minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: t.round(12), backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' },
    badgeText: { color: t.onAccent, fontSize: 13, fontWeight: '900' },
    avatar: { alignItems: 'center', justifyContent: 'center', borderRadius: t.r.pill, backgroundColor: t.well, overflow: 'hidden' },
    friend: { gap: S.sm, paddingTop: S.md, borderTopWidth: t.edge(1), borderTopColor: t.border },
    name: { color: t.text, fontSize: 15, fontWeight: '800' },
    meta: { color: t.textDim, fontSize: 13, fontWeight: '600' },
    bar: { height: 8, borderRadius: t.r.pill, backgroundColor: t.well, overflow: 'hidden' },
    barFill: { height: '100%', borderRadius: t.r.pill, backgroundColor: t.accent },
    actions: { flexDirection: 'row', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' },
    smallBtn: { minHeight: 40, paddingHorizontal: S.md, borderRadius: t.r.pill, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' },
    smallBtnText: { color: t.text, fontSize: 13, fontWeight: '800' },
    doneBtn: { backgroundColor: t.well },
    acceptBtn: { minHeight: 40, paddingHorizontal: S.md, borderRadius: t.r.pill, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' },
    dangerBtn: { minHeight: 40, paddingHorizontal: S.md, borderRadius: t.r.pill, borderWidth: t.edge(1), borderColor: t.danger, alignItems: 'center', justifyContent: 'center' },
    dangerText: { color: t.danger, fontSize: 13, fontWeight: '800' },
    linkBtn: { minHeight: 40, paddingHorizontal: S.sm, justifyContent: 'center' },
    linkDanger: { color: t.danger, fontSize: 13, fontWeight: '700' },
    picks: { gap: S.xs },
    pick: { minHeight: 44, paddingHorizontal: S.md, borderRadius: t.r.md, backgroundColor: t.well, borderWidth: t.edge(1), borderColor: t.border, justifyContent: 'center' },
    pickText: { color: t.text, fontSize: 15, fontWeight: '700' },
    reqRow: { paddingTop: S.sm, borderTopWidth: t.edge(1), borderTopColor: t.border, flexWrap: 'wrap' },
    boardRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingVertical: S.sm, paddingHorizontal: S.sm, borderRadius: t.r.md },
    boardMe: { backgroundColor: t.primarySoft },
    rank: { width: 28, textAlign: 'center', color: t.text, fontSize: 18, fontWeight: '900' },
    stat: { color: t.text, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  });
