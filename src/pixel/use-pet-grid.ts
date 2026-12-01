import { useMemo } from 'react';

import { tintHex } from '@/shared/palette';
import type { PetKind, PetMood } from '@/shared/pets';
import { petGrid } from './sprites';

/** Pet çizimi; aynı türden ikinci pet renk tonuyla ayrılır. */
export const usePetGrid = (pet: { kind: PetKind; mood: PetMood }) => {
  const { species, variant } = pet.kind;
  const { mood } = pet;
  return useMemo(
    () => petGrid(species, mood, variant ? (hex) => tintHex(hex, { hue: variant * 75, chroma: 1 }) : undefined),
    [species, variant, mood],
  );
};
