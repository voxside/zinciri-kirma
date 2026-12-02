// Zincir kırılınca tam sıfırlama: seviye, TP, Halka, figürler ve seri. Bağımlılıksız. Testler: tests/loss.test.mjs
//
// TEK KAYNAK: seviye, bakiye ve envanter hiçbir yerde saklanmaz; "sıfırlama noktası"ndan SONRAKİ günlerden ve alımlardan
// hesaplanır. Bu yüzden eşitleme ya da sayfa yenileme eski seviyeyi/parayı geri getiremez: üzerine yazılacak değer yoktur.
//
// Sıfırlama noktası iki yerden gelir, en yenisi geçerlidir:
//   gun   kapanmış gün kırıksa (görevi vardı, bitmedi) o günün sonu — zincir kayıtlarından türetilir
//   test  Zaman Testi bir kırılma ürettiyse settings "reset:<gerçek gün>" = "TP|Halka" — Supabase'e de yazılır, geri alınabilir
//
// Kayıtlar (settings)
//   buy:…      ödenen Halka · yalnızca sıfırlama noktasından sonrakiler sayılır
//   repair:…   onarım bedeli · aynı kural
//   equip:/place:/fig:  takılanlar · aynı kural
//   loss:<gün> kırılma animasyonu görüldü

/** Bu günden önceki kırık günler sıfırlama yapmaz. */
export const RESET_START = '2026-12-02';

export interface LossDay {
  status: string;
  targetPoints: number;
  earnedPoints?: number;
}

const intact = (s: string) => s === 'full' || s === 'saved' || s === 'frozen';
export const nextDay = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/**
 * Sıfırlama yapan kapanmış günler, eskiden yeniye. Tek bir kırık gün yeter; zincir zaten kırık olsa da o arada
 * kazanılan emek sıfırlanır. Görevi olmayan gün nötrdür. Son sıfırlamadan beri hiç emek yoksa yeni sıfırlama sayılmaz
 * (iki hafta girilmediyse bir kez olur). streak: o gün kırılan zincirin uzunluğu.
 */
export function lossEvents(days: Record<string, LossDay>, today: string): { day: string; streak: number }[] {
  const out: { day: string; streak: number }[] = [];
  let run = 0;
  let gain = 0;
  let prev = '';
  for (const day of Object.keys(days).sort()) {
    if (day >= today) break;
    if (prev && nextDay(prev) !== day) run = 0;
    prev = day;
    const d = days[day];
    gain += Math.max(0, d.earnedPoints ?? (intact(d.status) ? 1 : 0)) + (intact(d.status) ? 1 : 0);
    if (intact(d.status)) run++;
    else if (d.status === 'broken' && d.targetPoints > 0) {
      if (day >= RESET_START && (gain > 0 || run > 0)) {
        out.push({ day, streak: run });
        gain = 0;
      }
      run = 0;
    }
  }
  return out;
}

/** Zaman Testi işareti */
export interface ResetMark {
  day: string;
  at: string;
  /** İşaret anında o günün kazancı (sonradan kazanılan bundan ayrılsın) */
  xp: number;
  coins: number;
}

export interface ResetPoint {
  /** Kimlik: animasyon ve onarım kayıtları buna bağlanır */
  id: string;
  /** Bu gün ve öncesi sayılmaz */
  day: string;
  /** Bu andan (ms) önceki alımlar sayılmaz */
  at: number;
  source: 'gun' | 'test';
  xp: number;
  coins: number;
  streak: number;
}

/** Bütün sıfırlama noktaları, eskiden yeniye. dayEnd: günün yerel bitişi (ms). */
export function resetPoints(events: readonly { day: string; streak: number }[], marks: readonly ResetMark[], dayEnd: (day: string) => number): ResetPoint[] {
  const list: ResetPoint[] = [
    ...events.map((e): ResetPoint => ({ id: e.day, day: e.day, at: dayEnd(e.day), source: 'gun', xp: 0, coins: 0, streak: e.streak })),
    ...marks.map((m): ResetPoint => ({ id: `test-${m.day}`, day: m.day, at: Date.parse(m.at), source: 'test', xp: m.xp, coins: m.coins, streak: 0 })),
  ];
  return list.sort((a, b) => a.at - b.at);
}

/**
 * Sıfırlamadan sonraki günler mi? Kırık günün kendisi sayılmaz. Zaman Testi işaretinin günü sayılır: işaret gün ortasında
 * konur, o günün işaretten önceki kazancı (cut.xp / cut.coins) ayrıca düşülür.
 */
export const counts = (day: string, cut: ResetPoint | undefined) => !cut || day > cut.day || (cut.source === 'test' && day === cut.day);

export interface Purchase {
  /** Kayıt anahtarı */
  key: string;
  price: number;
  /** Alındığı an (ms) */
  at: number;
}

/** Anahtardan kayıp ekini atar: "atki~2026-12-09" → "atki" */
export const plainKey = (key: string) => key.split('~')[0];
/** Sıfırlamadan sonra aynı ürün yeniden alınınca eski kaydın üstüne yazılmasın. */
export const lifeKey = (key: string, cut: string | undefined) => (cut ? `${key}~${cut.slice(-10)}` : key);

const alive = (p: { at: number }, from: number | undefined, until: number | undefined) => (from === undefined || p.at >= from) && (until === undefined || p.at < until);

/** Elde kalanlar: `from` anından sonra (ve verildiyse `until`den önce) alınanlar. */
export function inventoryOf(list: readonly Purchase[], from?: number, until?: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of list) {
    if (p.price <= 0 || !alive(p, from, until)) continue;
    const k = plainKey(p.key);
    out[k] = Math.max(out[k] ?? 0, p.price);
  }
  return out;
}

/** Sıfırlamadan sonra harcanan */
export const spentSince = (list: readonly { price: number; at: number }[], from?: number) => list.reduce((s, p) => s + (alive(p, from, undefined) ? Math.max(0, p.price) : 0), 0);
