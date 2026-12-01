// İlgi alanı petlerini tek yerde birleştirir: tür + haftalık durum + günlük zincir → ruh hali ve not.

import { useMemo } from 'react';

import { useToday } from '@/hooks/use-day';
import { useInterestWeeks } from '@/hooks/use-interests';
import { useAppNow } from '@/lib/app-time';
import type { BaseFigure } from '@/shared/figures';
import { type CatMood, chainAtRisk } from '@/shared/game';
import { daysLeftInWeek } from '@/shared/interests';
import { assignPets, needsHelp, type PetInput, type PetKind, petMood, type PetMood, petNote, type Species, SPECIES_LABEL } from '@/shared/pets';
import { petChoices } from '@/shared/settings';
import { useAppStore } from '@/store/app-store';
import { useSettings } from '@/store/settings-store';
import type { Interest } from '@/types/models';

export interface Pet {
  interest: Interest;
  kind: PetKind;
  /** Tür adı: "Kuş" */
  label: string;
  input: PetInput;
  mood: PetMood;
  note: string;
  /** Koç kendiliğinden konuşsun mu? */
  help: boolean;
}

const DAY = 86_400_000;
const gap = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

export function usePets(): Pet[] {
  const weeks = useInterestWeeks();
  const all = useAppStore((s) => s.interests);
  const sessions = useAppStore((s) => s.interestSessions);
  const items = useAppStore((s) => s.interestItems);
  const entries = useSettings((s) => s.entries);
  const hour = new Date(useAppNow()).getHours();
  const { today, progress } = useToday();
  const dayFull = progress.status === 'full' || progress.status === 'saved';
  const risk = chainAtRisk(progress.displayProgress, progress.targetPoints > 0, hour);

  return useMemo(() => {
    const kinds = assignPets(all, petChoices(entries));
    return weeks.map(({ interest, week }) => {
      let minutesToday = 0;
      let last = interest.startDay;
      for (const s of sessions) {
        if (s.interestId !== interest.id || s.deletedAt || s.day > today) continue;
        if (s.day === today) minutesToday += s.minutes;
        if (s.day > last) last = s.day;
      }
      const input: PetInput = {
        target: week.target,
        minutes: week.minutes,
        remaining: week.remaining,
        state: week.state,
        risky: week.risky,
        daysLeft: daysLeftInWeek(today),
        minutesToday,
        idleDays: Math.max(0, gap(last, today)),
        dayFull,
        chainRisk: risk,
      };
      const kind = kinds[interest.id];
      const label = SPECIES_LABEL[kind.species];
      const idea = items.find((x) => x.interestId === interest.id && x.kind === 'idea' && !x.deletedAt)?.text;
      return { interest, kind, label, input, mood: petMood(input), note: petNote(label, input, idea), help: needsHelp(input) };
    });
  }, [all, entries, weeks, sessions, items, today, dayFull, risk]);
}

const SLOTS = 4;
const MOOD_OF: Record<CatMood, PetMood> = { sad: 'worried', calm: 'calm', happy: 'happy', joy: 'joy' };

/** Temel figürler: aynı ilgi alanının peti zaten halkadaysa ikinci kez çizilmez; yer kalmadıysa beklerler. */
export function placedPets(list: readonly BaseFigure[], pets: Pet[], mood: CatMood): Pet[] {
  return list
    .filter((f) => !pets.slice(0, SLOTS).some((p) => p.kind.species === f.tag))
    .slice(0, Math.max(0, SLOTS - pets.length))
    .map((f) => ({
      interest: { id: f.id, name: f.name, category: '', vision: '', startDay: '', targets: [], createdAt: '', updatedAt: '' },
      kind: { species: f.tag as Species, variant: 0 },
      label: f.name,
      input: { target: 0, minutes: 0, remaining: 0, state: 'none', risky: false, daysLeft: 7, minutesToday: 0, idleDays: 0, dayFull: false, chainRisk: false },
      mood: MOOD_OF[mood],
      note: '',
      help: false,
    }));
}

/** Koçun önce konuşacağı pet: haftası riskte olan, sonra zinciri tehlikede olan. */
export const urgentPet = (pets: Pet[]): Pet | undefined =>
  pets.filter((p) => p.help).sort((a, b) => Number(b.input.risky) - Number(a.input.risky) || b.input.remaining - a.input.remaining)[0];
