/// <reference types="node" />
// Dürtme bildirimi: POST /api/send-nudge-push  { receiverId, messageKey }  ·  Authorization: Bearer <oturum anahtarı>
// Gönderen kimliği istekten değil, oturum anahtarından alınır. Arkadaşlık ve bugünkü dürtme kaydı sunucuda doğrulanır;
// böylece başkası adına ya da kayıtsız bildirim gönderilemez. Metin serbest değil: yalnızca hazır şablonlar.

import type { IncomingMessage, ServerResponse } from 'node:http';

import { isNudgeKey, nudgePush } from '../src/shared/friends.js';
import { adminClient, sendToUsers, vapidReady } from './_push.js';

type Req = IncomingMessage & { body?: unknown };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function handler(req: Req, res: ServerResponse) {
  const send = (status: number, body: object) => {
    res.setHeader('Cache-Control', 'no-store');
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'POST') return send(405, { error: 'Yalnızca POST.' });

  const token = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? '')?.[1]?.trim();
  if (!token) return send(401, { error: 'Oturum yok.' });

  const body = (typeof req.body === 'string' ? safeJson(req.body) : req.body) as { receiverId?: unknown; messageKey?: unknown } | null;
  const receiverId = body?.receiverId;
  const messageKey = body?.messageKey;
  if (typeof receiverId !== 'string' || !UUID.test(receiverId) || !isNudgeKey(messageKey)) return send(400, { error: 'Geçersiz istek.' });

  const sb = adminClient();
  if (!sb || !vapidReady()) return send(503, { error: 'Bildirimler henüz kurulmadı.' });

  try {
    const { data: who, error: authErr } = await sb.auth.getUser(token);
    const senderId = who?.user?.id;
    if (authErr || !senderId) return send(401, { error: 'Oturum geçersiz.' });
    if (senderId === receiverId) return send(400, { error: 'Geçersiz istek.' });

    const { data: fs } = await sb
      .from('friendships')
      .select('id')
      .eq('status', 'accepted')
      .or(`and(requester_id.eq.${senderId},addressee_id.eq.${receiverId}),and(requester_id.eq.${receiverId},addressee_id.eq.${senderId})`)
      .limit(1);
    if (!fs?.length) return send(403, { error: 'Yalnızca arkadaşlarına dürtme gönderebilirsin.' });

    // Bildirim yalnızca son 36 saatte gerçekten kaydedilmiş ve henüz bildirimi gitmemiş bir dürtme için gider. Damga
    // tek adımda konur: aynı uç tekrar tekrar çağrılsa da bir dürtme için tek bildirim çıkar (kayıt da günde bir).
    const since = new Date(Date.now() - 36 * 3600_000).toISOString();
    const { data: nudge } = await sb
      .from('friend_nudges')
      .update({ pushed_at: new Date().toISOString() })
      .eq('sender_id', senderId)
      .eq('receiver_id', receiverId)
      .eq('message_key', messageKey)
      .is('pushed_at', null)
      .gte('created_at', since)
      .select('id');
    if (!nudge?.length) return send(404, { error: 'Dürtme kaydı yok.' });

    const { data: me } = await sb.from('social_profiles').select('display_name').eq('id', senderId).maybeSingle();
    const r = await sendToUsers(sb, new Map([[receiverId, nudgePush(me?.display_name, messageKey)]]));
    return send(200, { sent: r.sent, failed: r.failed, cleaned: r.cleaned });
  } catch (e) {
    console.error('send-nudge-push:', e instanceof Error ? `${e.name}: ${e.message.slice(0, 300)}` : 'bilinmeyen hata');
    return send(502, { error: 'Bildirim gönderilemedi.' });
  }
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
