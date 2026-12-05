// Ana ekran sahnelerinin (Cam, Piksel) ortak girdisi.

import type { ChainDay, ChainStatus, TaskFace } from '@/types/models';

export interface SceneProps {
  today: string;
  firstDay: string;
  chainDays: Record<string, ChainDay>;
  streak: number;
  face: TaskFace;
  onFlip: () => void;
  onInspect: (day: string) => void;
  front: { progress: number; status: ChainStatus };
  back: { progress: number; status: ChainStatus };
  /** Yaklaşan alım sayısı (arka yüzde rozet, ön yüzde nokta) */
  alerts: number;
}
