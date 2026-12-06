// Fuzuli: Alınacaklar'ın içinde "şart değil ama gözüm kaldı" listesi. Ayrı bir kayıt türü yok: alınacak görevinin
// işareti (sourceRef: 'fuzuli') farklıdır, bu yüzden veritabanı, senkron, puan ve zincir kuralları aynen kalır.
// Fuzuli öğeleri güne planlanmaz (planDate boş): günün hedefine eklenmez, Alınacaklar sekmesinin sayısına girmez.
// Testler: tests/fuzuli.test.mjs

export const FUZULI_REF = 'fuzuli';
export const FUZULI_TITLE = 'Fuzuli';
export const FUZULI_SUBTITLE = 'Şart değil ama gözüm kaldı';

interface Ref {
  sourceRef?: string | null;
}

export const isFuzuli = (t: Ref) => t.sourceRef === FUZULI_REF;

/** Tek dokunuşla taşıma: Fuzuli'ye ya da Alınacaklar'a. Yalnızca işaret değişir. */
export const moveToFuzuli = (to: boolean): { sourceRef: string | undefined } => ({ sourceRef: to ? FUZULI_REF : undefined });

/** Hızlı eklenen Fuzuli öğesi: alınacak, güne planlı değil */
export const newFuzuli = (title: string) => ({ category: 'shopping' as const, title: title.trim(), planDate: null, sourceRef: FUZULI_REF });

/** Alınacaklar ekranı: gerekli olanlar ve Fuzuli ayrı kartlarda */
export function splitShopping<T extends Ref>(list: readonly T[]): { needed: T[]; fuzuli: T[] } {
  const needed: T[] = [];
  const fuzuli: T[] = [];
  for (const t of list) (isFuzuli(t) ? fuzuli : needed).push(t);
  return { needed, fuzuli };
}
