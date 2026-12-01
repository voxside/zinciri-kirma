// Kullanıcının PNG karakterleri: public/characters/manifest.json bir kez okunur. Dosya yoksa ya da bozuksa liste boş kalır.

import { Platform } from 'react-native';
import { create } from 'zustand';

import { CATALOG, type MarketItem, parseManifest } from '@/shared/market';

export const useCharacters = create<{ items: readonly MarketItem[] }>(() => ({ items: CATALOG }));

let asked = false;
export async function loadCharacters(): Promise<void> {
  if (asked || Platform.OS !== 'web') return;
  asked = true;
  try {
    const res = await fetch('/characters/manifest.json');
    if (!res.ok) return;
    const own = parseManifest(await res.json());
    if (own.length) useCharacters.setState({ items: [...CATALOG, ...own] });
  } catch {
    asked = false; // çevrimdışı açılış: market açılınca yeniden denenir
  }
}
