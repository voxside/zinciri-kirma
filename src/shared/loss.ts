// Zincir kırılınca kayıp: alınan her ürün düşer, Halka bakiyesi aynı kalır. Bağımlılıksız. Testler: tests/loss.test.mjs
//
// Kayıp ayrıca saklanmaz; zincir kayıtlarından türetilir. Bu yüzden her cihaz aynı envanteri görür ve bir cihazın
// geç gelen kaydı günü kurtarırsa envanter kendiliğinden geri gelir.
//
// Şema
//   kazanılan (türetilir)  zincir günleri + sandıklar
//   harcanan  (kayıt)      settings "buy:<ürün>[@gün|@sıra][~son kayıp günü]" = ödenen Halka
//   bakiye                 kazanılan − harcanan                → kayıptan ETKİLENMEZ
//   envanter               son kayıp gününden SONRA alınanlar  → kayıpta boşalır
//   onarım    (kayıt)      settings "repair:<kayıp günü>" = ödenen bedel; yoksa zincir kırık ve boştur
//   takılı    (kayıt)      settings "equip:<yer>" (envanterde yoksa yok sayılır)
//   görüldü   (kayıt)      settings "loss:<gün>" = true (animasyon bütün cihazlarda bir kez oynar)

/** Bu günden önceki kırılmalar kayba yol açmaz. */
export const LOSS_START = '2026-12-03';

export interface LossDay {
  status: string;
  targetPoints: number;
}

const intact = (s: string) => s === 'full' || s === 'saved' || s === 'frozen';
const next = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/**
 * Zincirin gerçekten kırıldığı kapanmış günler, eskiden yeniye. En az bir sağlam halkası olan zincir kırılabilir;
 * hiç görevi olmayan gün nötrdür, zaten kırık zincirin devam eden boş günleri yeni kayıp sayılmaz.
 */
export function lossEvents(days: Record<string, LossDay>, today: string): { day: string; streak: number }[] {
  const out: { day: string; streak: number }[] = [];
  let run = 0;
  let prev = '';
  for (const day of Object.keys(days).sort()) {
    if (day >= today) break;
    if (prev && next(prev) !== day) run = 0;
    prev = day;
    const d = days[day];
    if (intact(d.status)) run++;
    else if (d.status === 'broken' && d.targetPoints > 0) {
      if (run > 0 && day >= LOSS_START) out.push({ day, streak: run });
      run = 0;
    }
  }
  return out;
}

export const lossDays = (days: Record<string, LossDay>, today: string) => lossEvents(days, today).map((e) => e.day);

export interface Purchase {
  /** Kayıt anahtarı */
  key: string;
  price: number;
  /** Alındığı yerel gün */
  day: string;
}

/** Anahtardan kayıp ekini atar: "atki~2026-12-09" → "atki" */
export const plainKey = (key: string) => key.split('~')[0];
/** Kayıptan sonra aynı ürün yeniden alınınca eski ödemenin üstüne yazılmasın. */
export const lifeKey = (key: string, loss: string | undefined) => (loss ? `${key}~${loss}` : key);

/** Elde kalanlar: son kayıptan sonra alınanlar. `until` verilirse o güne kadar alınanlar (kayıp anındaki envanter). */
export function inventoryOf(list: readonly Purchase[], after: string | undefined, until?: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of list) {
    if (p.price <= 0 || (after && p.day <= after) || (until && p.day > until)) continue;
    const k = plainKey(p.key);
    out[k] = Math.max(out[k] ?? 0, p.price);
  }
  return out;
}
