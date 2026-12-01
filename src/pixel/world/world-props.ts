export interface WorldProps {
  /** Gökyüzünün dakikası (0–1439) */
  minute: number;
  /** Cam görünüm: gökyüzü atmosferin okunabilir tonlarını kullanır */
  glass: boolean;
  /** Ay evresi 0..1 */
  phase: number;
  /** Günün ilerlemesi 0..1 */
  progress: number;
  full: boolean;
  risk: boolean;
  /** Canlı katman oynasın mı? (yalnızca ana ekranda) */
  live: boolean;
  /** Hareketi azalt */
  still: boolean;
  /** Çiçek ve kelebek renkleri (#RRGGBB) */
  colors: readonly string[];
}
