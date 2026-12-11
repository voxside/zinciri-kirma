-- Arkadaş dürtmesi (günde bir) ve haftalık sıralama alanları. 20261211000000_friends.sql'den sonra çalışır.
-- Mevcut veriyi silmez/değiştirmez; tekrar çalıştırmak güvenlidir.

-- ── Haftalık sıralama: arkadaşa görünen özet tablosuna ────────────────────
alter table social_profiles
  add column if not exists weekly_active_days    integer not null default 0 check (weekly_active_days between 0 and 7),
  add column if not exists weekly_avg_completion integer not null default 0 check (weekly_avg_completion between 0 and 100),
  add column if not exists week_start_date       date;

-- ── Dürtmeler ──────────────────────────────────────────────────────────────
create table if not exists friend_nudges (
  id          uuid primary key default gen_random_uuid(),
  sender_id   uuid not null references profiles on delete cascade,
  receiver_id uuid not null references profiles on delete cascade,
  -- Serbest metin yok: yalnızca hazır şablonlar.
  message_key text not null check (message_key in ('keep_going', 'dont_break', 'almost_there')),
  -- Gönderenin yerel günü (uygulama yollar); yoksa sunucu günü.
  nudge_date  date not null default current_date,
  is_read     boolean not null default false,
  -- Bildirim gönderildi (yalnızca sunucu yazar): aynı dürtme için ikinci bildirim gitmez.
  pushed_at   timestamptz,
  created_at  timestamptz not null default now(),
  check (sender_id <> receiver_id),
  unique (sender_id, receiver_id, nudge_date)
);
create index if not exists friend_nudges_receiver on friend_nudges (receiver_id, is_read);

-- Alıcı yalnızca "okundu" işaretini değiştirebilir.
create or replace function guard_nudge() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.is_read and not new.is_read then
    new.is_read := true;
  end if;
  new.id := old.id;
  new.sender_id := old.sender_id;
  new.receiver_id := old.receiver_id;
  new.message_key := old.message_key;
  new.nudge_date := old.nudge_date;
  new.created_at := old.created_at;
  -- Bildirim damgasını yalnızca sunucu (oturumsuz, gizli anahtar) koyar.
  if (select auth.uid()) is not null then
    new.pushed_at := old.pushed_at;
  end if;
  return new;
end $$;

drop trigger if exists friend_nudges_guard on friend_nudges;
create trigger friend_nudges_guard
  before update on friend_nudges
  for each row execute function guard_nudge();

alter table friend_nudges enable row level security;

drop policy if exists nudges_select on friend_nudges;
create policy nudges_select on friend_nudges for select
  using ((select auth.uid()) in (sender_id, receiver_id));

drop policy if exists nudges_insert on friend_nudges;
create policy nudges_insert on friend_nudges for insert
  with check (
    sender_id = (select auth.uid())
    and is_read = false
    and pushed_at is null
    -- Saat dilimi farkı için ±1 gün payı; geçmişe/geleceğe dürtme birikmez.
    and nudge_date between current_date - 1 and current_date + 1
    and exists (
      select 1 from friendships f
      where f.status = 'accepted'
        and ((f.requester_id = sender_id and f.addressee_id = receiver_id)
          or (f.requester_id = receiver_id and f.addressee_id = sender_id))
    )
  );

drop policy if exists nudges_update on friend_nudges;
create policy nudges_update on friend_nudges for update
  using (receiver_id = (select auth.uid()))
  with check (receiver_id = (select auth.uid()) and is_read = true);

-- ── Arkadaş listesi tek çağrıda ───────────────────────────────────────────
-- Kabul edilmiş arkadaş: ad, karakter, zincir, yüzde ve haftalık alanlar.
-- Bekleyen istek: yalnızca ad ve karakter (zincir/yüzde gizli).
-- Reddedilen istek, isteyene "bekliyor" görünür (reddedildiği söylenmez); reddedene hiç görünmez.
drop function if exists my_friendships();
create function my_friendships()
returns table (
  friendship_id         uuid,
  friend_id             uuid,
  direction             text,
  status                text,
  display_name          text,
  selected_character_id text,
  current_streak        integer,
  daily_completion_rate integer,
  stats_day             date,
  weekly_active_days    integer,
  weekly_avg_completion integer,
  week_start_date       date,
  created_at            timestamptz
)
language sql stable security definer set search_path = public as $$
  with me as (select (select auth.uid()) as id)
  select
    f.id,
    s.id,
    case when f.requester_id = me.id then 'outgoing' else 'incoming' end,
    case when f.status = 'rejected' then 'pending' else f.status end,
    s.display_name,
    s.selected_character_id,
    case when f.status = 'accepted' then s.current_streak end,
    case when f.status = 'accepted' then s.daily_completion_rate end,
    case when f.status = 'accepted' then s.stats_day end,
    case when f.status = 'accepted' then s.weekly_active_days end,
    case when f.status = 'accepted' then s.weekly_avg_completion end,
    case when f.status = 'accepted' then s.week_start_date end,
    f.created_at
  from friendships f
  cross join me
  join social_profiles s on s.id = case when f.requester_id = me.id then f.addressee_id else f.requester_id end
  where me.id is not null
    and me.id in (f.requester_id, f.addressee_id)
    and (f.status <> 'rejected' or f.requester_id = me.id)
  order by f.created_at;
$$;

revoke all on function my_friendships() from public, anon;
grant execute on function my_friendships() to authenticated;
