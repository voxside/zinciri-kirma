-- Arkadaşlık: davet kodu, arkadaşlık istekleri ve arkadaşlara görünen özet.
-- Mevcut veriyi silmez/değiştirmez; tekrar çalıştırmak güvenlidir.
--
-- Neden profiles değil de ayrı tablo (social_profiles)? RLS satır bazlıdır, sütun seçemez. Arkadaşa profiles satırını
-- açmak, aynı satırdaki settings (ad, saatler, su, market…) ve push_token sütunlarını da açardı. Bu yüzden arkadaşa
-- görünen her şey yalnızca bu dar tabloda durur: ad, karakter, zincir günü, bugünkü yüzde. Görev/rutin/not
-- tablolarının RLS kurallarına dokunulmaz; arkadaşlar birbirinin görev metnini hiçbir yoldan okuyamaz.

-- ── Arkadaşa görünen özet ──────────────────────────────────────────────────
create table if not exists social_profiles (
  id                    uuid primary key references profiles on delete cascade,
  display_name          text check (char_length(display_name) <= 40),
  friend_code           text not null unique,
  selected_character_id text check (char_length(selected_character_id) <= 40),
  current_streak        integer not null default 0 check (current_streak between 0 and 100000),
  daily_completion_rate integer not null default 0 check (daily_completion_rate between 0 and 100),
  -- Yüzdenin ait olduğu gün (kullanıcının yerel günü). Eski günün yüzdesi "bugün" sayılmaz.
  stats_day             date,
  updated_at            timestamptz not null default now()
);

-- Davet kodu: ZNC- + 5 karakter (karışan 0/O/1/I yok). ~33 milyon olasılık: tahminle kod bulmak zor.
create or replace function new_friend_code() returns text
language plpgsql volatile set search_path = public as $$
declare
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text;
begin
  loop
    c := 'ZNC-';
    for i in 1..5 loop
      c := c || substr(abc, 1 + floor(random() * 32)::int, 1);
    end loop;
    exit when not exists (select 1 from social_profiles where friend_code = c);
  end loop;
  return c;
end $$;

-- Yeni profil açılınca özet satırı ve kod otomatik oluşur.
create or replace function handle_new_profile_social() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into social_profiles (id, display_name, friend_code)
  values (new.id, new.display_name, new_friend_code())
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_profile_created_social on profiles;
create trigger on_profile_created_social
  after insert on profiles
  for each row execute function handle_new_profile_social();

-- Mevcut kullanıcılar: kodsuz kimse kalmasın (backfill).
insert into social_profiles (id, display_name, friend_code)
select p.id, p.display_name, new_friend_code()
from profiles p
where not exists (select 1 from social_profiles s where s.id = p.id);

-- Kod ve kimlik kullanıcı tarafından değiştirilemez; damga sunucuda.
create or replace function guard_social_profile() returns trigger
language plpgsql set search_path = public as $$
begin
  new.id := old.id;
  new.friend_code := old.friend_code;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists social_profiles_guard on social_profiles;
create trigger social_profiles_guard
  before update on social_profiles
  for each row execute function guard_social_profile();

-- ── Arkadaşlık istekleri ───────────────────────────────────────────────────
create table if not exists friendships (
  id           uuid primary key default gen_random_uuid(),
  requester_id uuid not null references profiles on delete cascade,
  addressee_id uuid not null references profiles on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (requester_id <> addressee_id)
);

-- İki kişi arasında yönü ne olursa olsun tek kayıt.
create unique index if not exists friendships_pair
  on friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists friendships_addressee on friendships (addressee_id);

-- Güncellemede yalnızca durum değişir; taraflar ve oluşturma anı sabit.
create or replace function guard_friendship() returns trigger
language plpgsql set search_path = public as $$
begin
  new.id := old.id;
  new.requester_id := old.requester_id;
  new.addressee_id := old.addressee_id;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists friendships_guard on friendships;
create trigger friendships_guard
  before update on friendships
  for each row execute function guard_friendship();

-- ── RLS ────────────────────────────────────────────────────────────────────
alter table social_profiles enable row level security;
alter table friendships enable row level security;

drop policy if exists social_own_select on social_profiles;
create policy social_own_select on social_profiles for select
  using (id = (select auth.uid()));

drop policy if exists social_friend_select on social_profiles;
create policy social_friend_select on social_profiles for select
  using (exists (
    select 1 from friendships f
    where f.status = 'accepted'
      and ((f.requester_id = (select auth.uid()) and f.addressee_id = social_profiles.id)
        or (f.addressee_id = (select auth.uid()) and f.requester_id = social_profiles.id))
  ));

drop policy if exists social_own_update on social_profiles;
create policy social_own_update on social_profiles for update
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists friendships_select on friendships;
create policy friendships_select on friendships for select
  using ((select auth.uid()) in (requester_id, addressee_id));

drop policy if exists friendships_insert on friendships;
create policy friendships_insert on friendships for insert
  with check (requester_id = (select auth.uid()) and status = 'pending');

drop policy if exists friendships_update on friendships;
create policy friendships_update on friendships for update
  using (addressee_id = (select auth.uid()))
  with check (addressee_id = (select auth.uid()) and status in ('accepted', 'rejected'));

drop policy if exists friendships_delete on friendships;
create policy friendships_delete on friendships for delete
  using ((select auth.uid()) in (requester_id, addressee_id));

-- ── Kodla arama: yalnızca tam eşleşme, yalnızca ad ve karakter döner ──────
create or replace function find_user_by_friend_code(target_code text)
returns table (id uuid, display_name text, selected_character_id text)
language sql stable security definer set search_path = public as $$
  select s.id, s.display_name, s.selected_character_id
  from social_profiles s
  where (select auth.uid()) is not null
    and s.friend_code = upper(regexp_replace(coalesce(target_code, ''), '\s', '', 'g'))
  limit 1;
$$;

revoke all on function find_user_by_friend_code(text) from public, anon;
grant execute on function find_user_by_friend_code(text) to authenticated;
revoke all on function new_friend_code() from public, anon, authenticated;
