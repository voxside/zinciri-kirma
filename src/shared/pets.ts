// İlgi alanı petleri: tür eşleşmesi, ruh hali ve kısa koç notu. Bağımlılıksız; yapay zekâ kullanmaz.
// Testler: tests/pets.test.mjs

export const SPECIES = ['tilki', 'kus', 'kunduz', 'tavsan', 'baykus', 'kurbaga', 'penguen', 'kaplumbaga'] as const;
export type Species = (typeof SPECIES)[number];

/**
 * Kimlikler (tilki, kus…) eski hayvan adlarıdır; kayıtlarda, kişinin seçimlerinde ve market eşleşmelerinde geçtikleri için
 * değişmez. Ekranda her biri bir deniz canlısıdır (çizim: src/glass/sea-art.tsx).
 */
export const SPECIES_LABEL: Record<Species, string> = {
  tilki: 'Ahtapot',
  kus: 'Denizatı',
  kunduz: 'Keşiş yengeci',
  tavsan: 'Vatoz',
  baykus: 'Denizanası',
  kurbaga: 'Pembe balık',
  penguen: 'Mavi balık',
  kaplumbaga: 'Yeşil balık',
};

export const isSpecies = (x: unknown): x is Species => SPECIES.includes(x as Species);

// Kelime başından eşleşir: "spor" → "spor salonu" olur, "transport" olmaz.
const KEYWORDS: [Species, string[]][] = [
  ['tilki', ['kod', 'yazilim', 'program', 'web', 'uygulama', 'bilisim', 'veri', 'robot', 'elektronik', 'oyun gelistir']],
  ['kus', ['muzik', 'gitar', 'piyano', 'keman', 'baglama', 'bateri', 'davul', 'sarki', 'san ', 'nota']],
  ['kunduz', ['tasarim', 'atolye', 'taki', 'ahsap', 'seramik', 'resim', 'cizim', 'el is', 'dikis', 'grafik', 'zanaat', 'moda', 'mimari']],
  ['tavsan', ['spor', 'kosu', 'fitness', 'yuzme', 'bisiklet', 'futbol', 'basketbol', 'yoga', 'saglik', 'dans', 'yuruyus']],
  ['baykus', ['oku', 'kitap', 'yazi ', 'yazar', 'uretim', 'arastir', 'tarih', 'felsefe', 'ders', 'akademi', 'icerik', 'blog']],
  ['kurbaga', ['dil ', 'ingilizce', 'almanca', 'fransizca', 'ispanyolca', 'konusma']],
  ['penguen', ['yemek', 'mutfak', 'asci', 'pasta', 'kahve', 'seyahat']],
  ['kaplumbaga', ['doga', 'bahce', 'bitki', 'meditasyon', 'fotograf', 'satranc', 'finans']],
];

const TR: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
const plain = (s: string) =>
  ` ${s.toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (c) => TR[c]).replace(/[^a-z0-9]+/g, ' ')} `;

/** Addan ya da kategoriden tür; bulunmazsa null. Ad önceliklidir, adda ilk geçen kelime kazanır. */
export function speciesFor(name: string, category: string): Species | null {
  for (const raw of [name, category]) {
    const text = plain(raw);
    let best: { at: number; species: Species } | null = null;
    for (const [species, words] of KEYWORDS) {
      for (const w of words) {
        const at = text.indexOf(` ${w}`);
        if (at >= 0 && (!best || at < best.at)) best = { at, species };
      }
    }
    if (best) return best.species;
  }
  return null;
}

export interface PetOwner {
  id: string;
  name: string;
  category: string;
  createdAt: string;
  deletedAt?: string;
}
export interface PetKind {
  species: Species;
  /** Aynı türden kaçıncı (0, 1, 2…): renk tonu buna göre değişir */
  variant: number;
}

/**
 * Her ilgi alanına tür atar. Sıra eskiden yeniyedir ve silinmişler de sayılır; böylece her cihazda aynı sonuç çıkar,
 * bir alan silinince ötekilerin hayvanı değişmez. `chosen`: kullanıcının elle seçtikleri.
 */
export function assignPets(list: PetOwner[], chosen: Record<string, string> = {}): Record<string, PetKind> {
  const sorted = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const used: Record<string, number> = {};
  const out: Record<string, PetKind> = {};
  for (const i of sorted) {
    const manual = chosen[i.id];
    // Eşleşen tür doluysa da korunur (renk tonu ayırır); eşleşme yoksa en az kullanılan tür.
    const spare = [...SPECIES].reverse().reduce((a, b) => ((used[b] ?? 0) < (used[a] ?? 0) ? b : a));
    const species = isSpecies(manual) ? manual : (speciesFor(i.name, i.category) ?? spare);
    out[i.id] = { species, variant: used[species] ?? 0 };
    used[species] = (used[species] ?? 0) + 1;
  }
  return out;
}

/** joy: coşkulu · happy: mutlu · calm: sakin · worried: durgun · asleep: uyuyor */
export type PetMood = 'joy' | 'happy' | 'calm' | 'worried' | 'asleep';
export const MOOD_LABEL: Record<PetMood, string> = {
  joy: 'Coşkulu',
  happy: 'Mutlu',
  calm: 'Sakin',
  worried: 'Durgun',
  asleep: 'Uyuyor',
};

export interface PetInput {
  target: number;
  minutes: number;
  remaining: number;
  state: string;
  risky: boolean;
  /** Haftanın kalan günü, bugün dahil (1–7) */
  daysLeft: number;
  minutesToday: number;
  /** Son kayıttan bu yana gün (hiç kayıt yoksa başlangıçtan) */
  idleDays: number;
  /** Günlük zincir: bugün tamamlandı mı / tehlikede mi */
  dayFull: boolean;
  chainRisk: boolean;
}

const IDLE = 10;
const isIdle = (p: PetInput) => p.idleDays >= IDLE && p.state !== 'sealed';

/** İlgi alanı haftanın gidişatının belirgin gerisinde mi? */
const isBehind = (p: PetInput) => p.state === 'open' && p.daysLeft <= 4 && p.minutes < p.target * 0.25;

export function petMood(p: PetInput): PetMood {
  const trouble = p.risky || isBehind(p);
  const onPace = p.minutes > 0 && p.minutes >= p.target * ((7 - p.daysLeft) / 7);
  let mood: PetMood;
  if (isIdle(p) || (p.state === 'none' && p.minutes === 0)) mood = 'asleep';
  else if (p.state === 'sealed') mood = 'joy';
  else if (p.minutesToday > 0) mood = trouble ? 'calm' : p.dayFull ? 'joy' : 'happy';
  else if (trouble) mood = 'worried';
  else mood = p.dayFull || onPace ? 'happy' : 'calm';
  // Ortak zincir tehlikedeyse bütün petler durgunlaşır.
  if (p.chainRisk && mood !== 'asleep') return mood === 'joy' ? 'calm' : 'worried';
  return mood;
}

/** Koçun kendiliğinden konuşacağı durumlar. */
export const needsHelp = (p: PetInput) => p.risky || isBehind(p) || isIdle(p) || (p.chainRisk && p.state === 'open');

const span = (min: number) => {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  return h ? (m % 60 ? `${h} sa ${m % 60} dk` : `${h} sa`) : `${m} dk`;
};

/** Bugün için gereken pay (5 dk'ya yuvarlanır). */
export const todayShare = (p: PetInput) =>
  p.state === 'open' ? Math.min(p.remaining, Math.ceil(p.remaining / Math.max(1, p.daysLeft) / 5) * 5) : 0;

/** O ilgi alanına ve petine özel kısa not. `idea`: "Neler Yapabilirim?" listesinden ilk fikir. */
export function petNote(petName: string, p: PetInput, idea?: string): string {
  const step = idea ? `“${idea.length > 60 ? `${idea.slice(0, 57)}…` : idea}”` : null;
  const tail = step ? `: ${step}` : '';
  const share = todayShare(p);
  if (isIdle(p)) {
    return `${petName} ${p.idleDays} gündür seni bekliyor. ${step ? `${step} için 10 dakika ayır` : '10 dakikalık küçük bir başlangıç yap'}, uyansın.`;
  }
  if (p.state === 'none') return `Haftalık hedef yok. Hedef verirsen ${petName} de zincire katılır.`;
  if (p.state === 'sealed') {
    if (p.chainRisk) return 'Bu haftanın halkası tamam. Şimdi günlük zinciri kurtar: en kısa görevle başla.';
    return `Bu haftanın halkası mühürlü. ${step ? `Sıradaki adım: ${step}.` : 'Sıradaki adımını yazmak için iyi bir an.'}`;
  }
  if (p.risky) {
    const when = p.daysLeft === 1 ? 'Bu gece hafta kapanıyor' : `Haftanın bitmesine ${p.daysLeft} gün var`;
    return `${when}, ${span(p.remaining)} eksik. Bugün ${span(share)} ayır${tail}.`;
  }
  if (isBehind(p)) return `Haftanın yarısı geçti, ${petName} geride kaldı. Bugün ${span(share)} yeter${tail}.`;
  if (p.chainRisk) return `Günlük zincir tehlikede, ${petName} durgunlaştı. Önce bugünün kısa bir görevini bitir.`;
  if (p.minutesToday > 0) return `Bugün ${span(p.minutesToday)} çalıştın. Bu hafta ${span(p.remaining)} kaldı.`;
  return `Bugün ${span(share)} ayırırsan haftaya yayılmış olur${tail}.`;
}

/** Yapay zekâ koçundan istenen kısa, alana özel öneri (mevcut "Soru sor" hakkıyla gider). */
export const NUDGE_TAG = 'Pet önerisi:';
export const nudgeQuestion = (p: PetInput) =>
  `${NUDGE_TAG} Yalnızca bu ilgi alanı için en fazla 2 cümle yaz. İlk cümle bugün yapacağım tek, somut, süresi belli iş; ikinci cümle nedeni. ` +
  `Başlık, madde ve övgü yok. Bu hafta ${span(p.minutes)} / ${span(p.target)}, bugün ${span(p.minutesToday)}, haftanın bitmesine ${p.daysLeft} gün.`;

/** Tek satırlık durum: yalnızca sayılar (ana ekrandaki uyarı). */
export function petFacts(p: PetInput): string {
  if (isIdle(p)) return `${p.idleDays} gündür kayıt yok`;
  if (p.state === 'open') return `${span(p.minutes)} / ${span(p.target)} · ${p.daysLeft === 1 ? 'son gün' : `${p.daysLeft} gün`}`;
  return `Bu hafta ${span(p.minutes)}`;
}
