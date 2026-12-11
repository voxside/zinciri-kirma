// Arkadaşa görünen özet (social_profiles): ad, karakter, zincir, bugünkü yüzde ve bu haftanın özeti. Değer değişince
// birkaç saniye bekleyip tek satır günceller; görev metinleri hiçbir zaman gönderilmez. Uygulama açılınca (ve gün
// değişince) arkadaş listesi ile okunmamış dürtmeler bir kez okunur. Kökte bir kez çağrılır.

import { useEffect, useMemo } from 'react';

import { useToday } from '@/hooks/use-day';
import { useAccountGate } from '@/lib/account-gate';
import { useCreativeOn } from '@/lib/creative';
import { supabase } from '@/lib/supabase';
import { type SocialSummary, summaryKey, weeklyStats } from '@/shared/friends';
import { isLinkIntact } from '@/shared/day-plan';
import { catOf } from '@/shared/figures';
import { equippedItems } from '@/shared/settings';
import { patchMe, useFriendsStore } from '@/store/friends-store';
import { usePrefs, useSettings } from '@/store/settings-store';

const DEBOUNCE_MS = 3000;
let lastSent = '';

export function useSocialSync(enabled: boolean) {
  const member = useAccountGate((s) => s.session === 'member');
  // Yaratıcı Mod'da depodaki veri deneme verisidir: arkadaşa gönderilmez.
  const creative = useCreativeOn();
  const on = enabled && member && !creative && !!supabase;
  const { today, progress, streak, chainDays } = useToday();
  const { name } = usePrefs();
  const entries = useSettings((s) => s.entries);
  const cat = catOf(equippedItems(entries).cat);

  const summary = useMemo<SocialSummary>(() => {
    const rate = Math.round(progress.displayProgress * 100);
    const week = weeklyStats(chainDays, today, rate, isLinkIntact(progress.status));
    return {
      display_name: name.trim() || null,
      selected_character_id: cat,
      current_streak: streak,
      daily_completion_rate: Math.max(0, Math.min(100, rate)),
      stats_day: today,
      weekly_active_days: week.activeDays,
      weekly_avg_completion: week.avgCompletion,
      week_start_date: week.weekStartDate,
    };
  }, [progress.displayProgress, progress.status, chainDays, today, name, cat, streak]);

  // Uygulama açılışı ve gün dönümü: arkadaşlar + dürtmeler.
  useEffect(() => {
    if (on) void useFriendsStore.getState().fetchFriendsData(today);
    else useFriendsStore.getState().reset();
  }, [on, today]);

  useEffect(() => {
    if (!on) {
      lastSent = '';
      return;
    }
    const key = summaryKey(summary);
    if (key === lastSent) return;
    const id = setTimeout(async () => {
      const { data } = await supabase!.auth.getSession();
      const uid = data.session?.user.id;
      if (!uid) return;
      const { error } = await supabase!.from('social_profiles').update(summary).eq('id', uid);
      if (!error) {
        lastSent = key;
        patchMe(
          {
            name: summary.display_name ?? 'İsimsiz',
            characterId: summary.selected_character_id,
            streak: summary.current_streak,
            weeklyActiveDays: summary.weekly_active_days,
            weeklyAvgCompletion: summary.weekly_avg_completion,
            weekStartDate: summary.week_start_date,
          },
          summary.stats_day,
        );
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [on, summary]);
}
