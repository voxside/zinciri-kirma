// Arkadaşlar, istekler, dürtmeler ve haftalık sıralama. Kalıcı değil: uygulama açılınca ve Arkadaşlar ekranı açılınca
// sunucudan okunur (canlı abonelik yok; kota harcamaz). Görev/rutin/not tablolarına hiç dokunmaz.
// Sunucu kuralları: supabase/migrations/20261211000000_friends.sql, 20261211010000_nudges_weekly.sql

import { create } from 'zustand';

import { sendNudgePush } from '@/lib/push-notifications';
import { supabase } from '@/lib/supabase';
import {
  type LeaderRow,
  type NudgeKey,
  isFriendCode,
  isNudgeKey,
  normalizeFriendCode,
  REQUEST_ERROR,
  type RequestBlock,
  weeklyLeaderboard,
} from '@/shared/friends';

export interface Friend {
  friendshipId: string;
  id: string;
  name: string;
  characterId: string | null;
  streak: number;
  dailyRate: number;
  statsDay: string | null;
  weeklyActiveDays: number;
  weeklyAvgCompletion: number;
  weekStartDate: string | null;
}

export interface FriendRequest {
  friendshipId: string;
  id: string;
  name: string;
  characterId: string | null;
  createdAt: string;
}

export interface Nudge {
  id: string;
  senderId: string;
  senderName: string;
  messageKey: NudgeKey;
  createdAt: string;
}

export interface MeSummary {
  id: string;
  name: string;
  characterId: string | null;
  streak: number;
  weeklyActiveDays: number;
  weeklyAvgCompletion: number;
  weekStartDate: string | null;
}

interface FriendsState {
  myFriendCode: string | null;
  me: MeSummary | null;
  friends: Friend[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  unreadNudges: Nudge[];
  /** Bugün dürtülen arkadaşların kimlikleri (günde bir) */
  sentNudgeIdsToday: Set<string>;
  weeklyLeaderboard: LeaderRow[];
  isLoading: boolean;
  /** Sunucu henüz hazır değil (SQL çalıştırılmadı) ya da bağlantı yok */
  error: string | null;
  /** Bu cihazda en son okunan gün (dürtme günü) */
  day: string | null;

  fetchFriendsData: (today: string) => Promise<void>;
  sendFriendRequest: (code: string) => Promise<{ ok: true; name: string } | { ok: false; error: string }>;
  respondToRequest: (friendshipId: string, accept: boolean) => Promise<boolean>;
  removeFriend: (friendshipId: string) => Promise<boolean>;
  sendNudge: (friendId: string, key: NudgeKey, today: string) => Promise<boolean>;
  fetchUnreadNudges: () => Promise<void>;
  markNudgeAsRead: (nudgeId: string) => Promise<void>;
  computeWeeklyLeaderboard: (today: string) => void;
  reset: () => void;
}

const EMPTY = {
  myFriendCode: null,
  me: null,
  friends: [],
  incomingRequests: [],
  outgoingRequests: [],
  unreadNudges: [],
  sentNudgeIdsToday: new Set<string>(),
  weeklyLeaderboard: [],
  isLoading: false,
  error: null,
  day: null,
};

const NOT_READY = 'Arkadaşlar şu an yüklenemedi. Bağlantını kontrol edip tekrar dene.';

async function uid(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

const nameOf = (s: string | null | undefined) => (s ?? '').trim() || 'İsimsiz';

interface FriendshipRow {
  friendship_id: string;
  friend_id: string;
  direction: 'incoming' | 'outgoing';
  status: 'pending' | 'accepted';
  display_name: string | null;
  selected_character_id: string | null;
  current_streak: number | null;
  daily_completion_rate: number | null;
  stats_day: string | null;
  weekly_active_days: number | null;
  weekly_avg_completion: number | null;
  week_start_date: string | null;
  created_at: string;
}

export const useFriendsStore = create<FriendsState>()((set, get) => ({
  ...EMPTY,

  async fetchFriendsData(today) {
    const me = await uid();
    if (!supabase || !me) return set({ ...EMPTY });
    const sb = supabase;
    set({ isLoading: true });
    const [mine, list, sent] = await Promise.all([
      sb.from('social_profiles').select('friend_code,display_name,selected_character_id,current_streak,weekly_active_days,weekly_avg_completion,week_start_date').eq('id', me).maybeSingle(),
      sb.rpc('my_friendships'),
      sb.from('friend_nudges').select('receiver_id').eq('sender_id', me).eq('nudge_date', today),
    ]);
    if (mine.error || list.error) {
      set({ isLoading: false, error: NOT_READY });
      return;
    }
    const rows = (list.data ?? []) as FriendshipRow[];
    const req = (r: FriendshipRow): FriendRequest => ({ friendshipId: r.friendship_id, id: r.friend_id, name: nameOf(r.display_name), characterId: r.selected_character_id, createdAt: r.created_at });
    const m = mine.data;
    set({
      myFriendCode: m?.friend_code ?? null,
      me: m
        ? {
            id: me,
            name: nameOf(m.display_name),
            characterId: m.selected_character_id,
            streak: m.current_streak ?? 0,
            weeklyActiveDays: m.weekly_active_days ?? 0,
            weeklyAvgCompletion: m.weekly_avg_completion ?? 0,
            weekStartDate: m.week_start_date,
          }
        : null,
      friends: rows
        .filter((r) => r.status === 'accepted')
        .map((r) => ({
          friendshipId: r.friendship_id,
          id: r.friend_id,
          name: nameOf(r.display_name),
          characterId: r.selected_character_id,
          streak: r.current_streak ?? 0,
          dailyRate: r.daily_completion_rate ?? 0,
          statsDay: r.stats_day,
          weeklyActiveDays: r.weekly_active_days ?? 0,
          weeklyAvgCompletion: r.weekly_avg_completion ?? 0,
          weekStartDate: r.week_start_date,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'tr')),
      incomingRequests: rows.filter((r) => r.status === 'pending' && r.direction === 'incoming').map(req),
      outgoingRequests: rows.filter((r) => r.status === 'pending' && r.direction === 'outgoing').map(req),
      sentNudgeIdsToday: new Set(((sent.data ?? []) as { receiver_id: string }[]).map((r) => r.receiver_id)),
      day: today,
      isLoading: false,
      error: null,
    });
    get().computeWeeklyLeaderboard(today);
    await get().fetchUnreadNudges();
  },

  async sendFriendRequest(input) {
    const fail = (b: Exclude<RequestBlock, null>) => ({ ok: false as const, error: REQUEST_ERROR[b] });
    const code = normalizeFriendCode(input);
    if (!isFriendCode(code)) return fail('invalid');
    const me = await uid();
    if (!supabase || !me) return { ok: false, error: 'Arkadaş eklemek için giriş yap.' };
    if (code === get().myFriendCode) return fail('self');
    const found = await supabase.rpc('find_user_by_friend_code', { target_code: code });
    if (found.error) return { ok: false, error: NOT_READY };
    const target = (found.data as { id: string; display_name: string | null }[] | null)?.[0];
    if (!target) return fail('not_found');
    if (target.id === me) return fail('self');
    const { friends, incomingRequests, outgoingRequests } = get();
    if (friends.some((f) => f.id === target.id)) return fail('friends');
    if (outgoingRequests.some((f) => f.id === target.id)) return fail('pending_out');
    if (incomingRequests.some((f) => f.id === target.id)) return fail('pending_in');
    const ins = await supabase.from('friendships').insert({ requester_id: me, addressee_id: target.id, status: 'pending' }).select('id,created_at').single();
    if (ins.error) {
      // Tekil dizin: iki kişi arasında zaten kayıt var (ör. eski reddedilmiş istek ya da listede henüz görünmeyen).
      if (ins.error.code === '23505') return fail('pending_out');
      return { ok: false, error: 'İstek gönderilemedi. Tekrar dene.' };
    }
    const name = nameOf(target.display_name);
    set({ outgoingRequests: [...outgoingRequests, { friendshipId: ins.data.id, id: target.id, name, characterId: null, createdAt: ins.data.created_at }] });
    return { ok: true, name };
  },

  async respondToRequest(friendshipId, accept) {
    if (!supabase) return false;
    const { error } = await supabase.from('friendships').update({ status: accept ? 'accepted' : 'rejected' }).eq('id', friendshipId);
    if (error) return false;
    set((s) => ({ incomingRequests: s.incomingRequests.filter((r) => r.friendshipId !== friendshipId) }));
    // Kabulde arkadaşın özeti artık okunabilir: listeyi yenile.
    if (accept) await get().fetchFriendsData(get().day ?? new Date().toISOString().slice(0, 10));
    return true;
  },

  async removeFriend(friendshipId) {
    if (!supabase) return false;
    const { error } = await supabase.from('friendships').delete().eq('id', friendshipId);
    if (error) return false;
    set((s) => ({
      friends: s.friends.filter((f) => f.friendshipId !== friendshipId),
      outgoingRequests: s.outgoingRequests.filter((f) => f.friendshipId !== friendshipId),
      incomingRequests: s.incomingRequests.filter((f) => f.friendshipId !== friendshipId),
    }));
    get().computeWeeklyLeaderboard(get().day ?? new Date().toISOString().slice(0, 10));
    return true;
  },

  async sendNudge(friendId, key, today) {
    const me = await uid();
    // Günde bir: ikinci deneme sessizce durur.
    if (!supabase || !me || get().sentNudgeIdsToday.has(friendId)) return false;
    const { error } = await supabase.from('friend_nudges').insert({ sender_id: me, receiver_id: friendId, message_key: key, nudge_date: today });
    // 23505: bugün başka cihazdan zaten dürtülmüş — yine "dürtüldü" sayılır.
    if (error && error.code !== '23505') return false;
    set((s) => ({ sentNudgeIdsToday: new Set([...s.sentNudgeIdsToday, friendId]) }));
    // Bildirim arka planda; başarısız olsa da dürtme kaydı durur.
    if (!error) void sendNudgePush(friendId, key).catch(() => {});
    return true;
  },

  async fetchUnreadNudges() {
    const me = await uid();
    if (!supabase || !me) return;
    const { data, error } = await supabase
      .from('friend_nudges')
      .select('id,sender_id,message_key,created_at')
      .eq('receiver_id', me)
      .eq('is_read', false)
      .order('created_at', { ascending: false })
      .limit(10);
    if (error) return;
    const names = new Map(get().friends.map((f) => [f.id, f.name]));
    set({
      unreadNudges: ((data ?? []) as { id: string; sender_id: string; message_key: string; created_at: string }[])
        // Artık arkadaş olmayanın dürtmesi gösterilmez.
        .filter((n) => isNudgeKey(n.message_key) && names.has(n.sender_id))
        .map((n) => ({ id: n.id, senderId: n.sender_id, senderName: names.get(n.sender_id) ?? 'Bir arkadaşın', messageKey: n.message_key as NudgeKey, createdAt: n.created_at })),
    });
  },

  async markNudgeAsRead(nudgeId) {
    set((s) => ({ unreadNudges: s.unreadNudges.filter((n) => n.id !== nudgeId) }));
    if (!supabase) return;
    await supabase.from('friend_nudges').update({ is_read: true }).eq('id', nudgeId);
  },

  computeWeeklyLeaderboard(today) {
    const { me, friends } = get();
    const rows = friends.map((f) => ({ id: f.id, name: f.name, characterId: f.characterId, streak: f.streak, weeklyActiveDays: f.weeklyActiveDays, weeklyAvgCompletion: f.weeklyAvgCompletion, weekStartDate: f.weekStartDate, isMe: false }));
    if (me && friends.length) rows.push({ ...me, isMe: true });
    set({ weeklyLeaderboard: weeklyLeaderboard(rows, today) });
  },

  reset: () => set({ ...EMPTY, sentNudgeIdsToday: new Set() }),
}));

/** Kendi özetim değişti (use-social-sync): sıralamadaki kendi satırım da güncellensin. */
export function patchMe(p: Partial<MeSummary>, today: string) {
  const me = useFriendsStore.getState().me;
  if (!me) return;
  useFriendsStore.setState({ me: { ...me, ...p } });
  useFriendsStore.getState().computeWeeklyLeaderboard(today);
}
