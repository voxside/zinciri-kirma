/// <reference types="node" />
// Akşam zincir hatırlatması: her gün 17:00 UTC (İstanbul 20:00) Vercel cron çağırır. Yalnızca
// "Authorization: Bearer ${CRON_SECRET}" ile çalışır. Hedef: hatırlatması açık, bugünkü yüzdesi 100'ün altında, bugün
// hatırlatılmamış ve en az bir bildirim aboneliği olan kullanıcılar. Görev metni okunmaz; yalnızca özet tablo.

import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import { dayIn, eveningReminder } from '../../src/shared/friends.js';
import { adminClient, type PushPayload, sendToUsers, vapidReady } from '../_push.js';

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const send = (status: number, body: object) => {
    res.setHeader('Cache-Control', 'no-store');
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };
  const secret = process.env.CRON_SECRET;
  if (!secret || !same(req.headers.authorization ?? '', `Bearer ${secret}`)) return send(401, { error: 'Yetkisiz.' });

  const sb = adminClient();
  if (!sb || !vapidReady()) return send(503, { error: 'Bildirimler henüz kurulmadı.' });

  try {
    const todayTR = dayIn(new Date(), 'Europe/Istanbul');

    // Aboneliği olan kullanıcılar (az sayıda); sonra onların profil ve özetleri.
    const { data: subs, error: subErr } = await sb.from('push_subscriptions').select('user_id');
    if (subErr) throw new Error(subErr.message);
    const withSub = [...new Set((subs ?? []).map((s: { user_id: string }) => s.user_id))];
    if (!withSub.length) return send(200, { targetedUsers: 0, sentCount: 0, failedCount: 0, cleanedSubscriptions: 0 });

    const { data: profs, error: pErr } = await sb
      .from('profiles')
      .select('id,last_reminder_sent_date')
      .in('id', withSub)
      .eq('evening_reminder_enabled', true);
    if (pErr) throw new Error(pErr.message);
    const due = (profs ?? []).filter((p: { last_reminder_sent_date: string | null }) => p.last_reminder_sent_date !== todayTR).map((p: { id: string }) => p.id);

    const { data: social, error: sErr } = due.length
      ? await sb.from('social_profiles').select('id,current_streak,daily_completion_rate,stats_day').in('id', due)
      : { data: [], error: null };
    if (sErr) throw new Error(sErr.message);
    const byId = new Map((social ?? []).map((s: { id: string; current_streak: number; daily_completion_rate: number; stats_day: string | null }) => [s.id, s]));

    const payloads = new Map<string, PushPayload>();
    for (const id of due) {
      const s = byId.get(id);
      // Bugünün yüzdesi yazılmamışsa (uygulama bugün açılmadı) 0 sayılır.
      const rate = s && s.stats_day === todayTR ? s.daily_completion_rate : 0;
      if (rate >= 100) continue;
      payloads.set(id, eveningReminder(s?.current_streak ?? 0));
    }

    const r = await sendToUsers(sb, payloads);
    if (r.reached.size) {
      const upd = await sb.from('profiles').update({ last_reminder_sent_date: todayTR }).in('id', [...r.reached]);
      if (upd.error) console.error('evening-reminder: tarih yazılamadı', upd.error.message);
    }
    return send(200, { targetedUsers: payloads.size, sentCount: r.sent, failedCount: r.failed, cleanedSubscriptions: r.cleaned });
  } catch (e) {
    console.error('evening-reminder:', e instanceof Error ? `${e.name}: ${e.message.slice(0, 300)}` : 'bilinmeyen hata');
    return send(500, { error: 'Hatırlatma çalışmadı.' });
  }
}
