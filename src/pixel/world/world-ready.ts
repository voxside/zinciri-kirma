// Piksel dünya gerçekten çizildi mi? Çizilemediyse (tuval açılamadı, bellek yetmedi) alttaki atmosfer görünür kalır.

import { create } from 'zustand';

export type WorldState = 'off' | 'ok' | 'failed';
export const useWorldState = create<{ state: WorldState }>(() => ({ state: 'off' }));
