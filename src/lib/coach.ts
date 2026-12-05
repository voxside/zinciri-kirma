// AI Koç istemcisi. Claude anahtarı burada yoktur; istek oturumla /api/coach'a gider.

import { Platform } from 'react-native';
import { create } from 'zustand';

import { supabase } from '@/lib/supabase';
import { syncNow } from '@/lib/sync';

export type CoachMode = 'roadmap' | 'trends' | 'mentor' | 'ask' | 'assess' | 'plan';

export interface AssessPayload {
  questions: { text: string; options: string[] }[];
}
export interface PlanPayload {
  level: string;
  style: string;
  tasks: { title: string; minutes: number }[];
}

export interface CoachReport {
  id: string;
  mode: CoachMode;
  interestId: string | null;
  question: string | null;
  text: string;
  payload: AssessPayload | PlanPayload | null;
  sources: { title: string; url: string }[];
  createdAt: string;
}

interface CoachState {
  userId: string | null;
  reports: CoachReport[];
  busy: CoachMode | null;
  error: string | null;
  /** Son yanıttan kalan günlük hak */
  remaining: number | null;
}

const EMPTY: CoachState = { userId: null, reports: [], busy: null, error: null, remaining: null };
export const useCoach = create<CoachState>(() => EMPTY);

const KEEP = 60;
const endpoint = () => {
  const base = process.env.EXPO_PUBLIC_API_URL ?? '';
  return Platform.OS === 'web' || base ? `${base}/api/coach` : null;
};

type Row = {
  id: string;
  mode: CoachMode;
  interest_id: string | null;
  question: string | null;
  body: string | null;
  payload: CoachReport['payload'];
  sources: CoachReport['sources'] | null;
  created_at: string;
};

// ── Erişim: Koç düğmesi yalnızca koçu açık hesaplarda görünür ──────────────────
const ACCESS_KEY = 'zinciri-kirma/coach-access';
type Access = { userId: string | null; allowed: boolean };
function readAccess(): Access {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(ACCESS_KEY) ?? 'null');
    if (v && typeof v.userId === 'string' && typeof v.allowed === 'boolean') return v;
  } catch {}
  return { userId: null, allowed: false };
}
function keepAccess(a: Access) {
  useCoachAccess.setState(a);
  try {
    globalThis.localStorage?.setItem(ACCESS_KEY, JSON.stringify(a));
  } catch {}
}
/** Son bilinen erişim; açılışta bekletmesin diye cihazda saklanır, girişte sunucuya yeniden sorulur. */
export const useCoachAccess = create<Access>(readAccess);

export async function checkCoachAccess() {
  const url = endpoint();
  if (!supabase || !url) return;
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session) return keepAccess({ userId: null, allowed: false });
  // Başka hesaba geçildiyse eski hesabın izni taşınmaz.
  if (useCoachAccess.getState().userId !== session.user.id) useCoachAccess.setState({ userId: session.user.id, allowed: false });
  try {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${session.access_token}` } });
    const json = (res.headers.get('content-type') ?? '').includes('json') ? await res.json() : null;
    if (res.ok && typeof json?.allowed === 'boolean') keepAccess({ userId: session.user.id, allowed: json.allowed });
  } catch {
    // Çevrimdışı: son bilinen durum kalır.
  }
}

/** Önceki yanıtlar (hesaba kayıtlı; her cihazda görünür). */
export async function loadReports() {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id ?? null;
  if (useCoach.getState().userId !== userId) useCoach.setState({ ...EMPTY, userId });
  if (!userId) return;
  const { data: rows, error } = await supabase
    .from('coach_reports')
    .select('id,mode,interest_id,question,body,payload,sources,created_at')
    .eq('status', 'ok')
    .order('created_at', { ascending: false })
    .limit(KEEP);
  if (error || useCoach.getState().userId !== userId) return;
  useCoach.setState({
    reports: (rows as Row[]).map((r) => ({
      id: r.id,
      mode: r.mode,
      interestId: r.interest_id,
      question: r.question,
      text: r.body ?? '',
      payload: r.payload ?? null,
      sources: r.sources ?? [],
      createdAt: r.created_at,
    })),
  });
}

export async function askCoach(mode: CoachMode, opts: { interestId?: string; question?: string; answers?: { q: string; a: string }[] } = {}): Promise<boolean> {
  if (useCoach.getState().busy) return false;
  const fail = (error: string) => {
    useCoach.setState({ busy: null, error });
    return false;
  };
  const url = endpoint();
  if (!supabase || !url) return fail('Koç bu sürümde kullanılamıyor.');
  useCoach.setState({ busy: mode, error: null });
  try {
    // Koç verileri sunucudan okur: son kayıtların önce buluta gitsin.
    await syncNow(true);
    const { data } = await supabase.auth.getSession();
    const session = data.session;
    if (!session) return fail('Koçu kullanmak için Ayarlar’dan giriş yap.');
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ mode, interestId: opts.interestId, question: opts.question, answers: opts.answers }),
    });
    const json = (res.headers.get('content-type') ?? '').includes('json') ? await res.json() : null;
    if (!json) return fail('Koç sunucusuna ulaşılamadı. Koç yalnızca yayınlanan sitede çalışır.');
    if (res.status === 403) keepAccess({ userId: session.user.id, allowed: false });
    if (!res.ok) return fail(typeof json.error === 'string' ? json.error : 'Koç yanıt veremedi.');
    const report: CoachReport = {
      id: json.id,
      mode,
      interestId: opts.interestId ?? null,
      question: opts.question ?? null,
      text: json.text ?? '',
      payload: json.payload ?? null,
      sources: json.sources ?? [],
      createdAt: new Date().toISOString(),
    };
    useCoach.setState((s) => ({
      userId: session.user.id,
      reports: [report, ...s.reports.filter((r) => r.id !== report.id)].slice(0, KEEP),
      busy: null,
      remaining: json.remaining ?? null,
    }));
    return true;
  } catch {
    return fail('Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.');
  }
}
